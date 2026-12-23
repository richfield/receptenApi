import express, { Request, Response } from 'express';
import axios from 'axios';
import * as jumboService from '../services/jumboService';

const router = express.Router();

const MAX_INGREDIENTS = 60;

const handleError = (error: unknown, res: Response, message: string) => {
    if (error instanceof jumboService.JumboNotConfiguredError) {
        res.status(503).json({ error: error.message });
        return;
    }
    // eslint-disable-next-line no-console
    console.error(message, axios.isAxiosError(error) ? `${error.response?.status} ${error.message}` : error);
    res.status(502).json({ error: message });
};

/**
 * @openapi
 * /jumbo/search:
 *   post:
 *     summary: Find Jumbo products for recipe ingredients
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [ingredients]
 *             properties:
 *               ingredients:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Up to three candidate products per ingredient
 *       503:
 *         description: Jumbo credentials are not configured
 */
router.post('/search', async (req: Request, res: Response) => {
    const { ingredients } = req.body as { ingredients?: unknown };
    if (!Array.isArray(ingredients) || ingredients.length === 0 || ingredients.length > MAX_INGREDIENTS
        || !ingredients.every(item => typeof item === 'string' && item.trim())) {
        res.status(400).json({ error: `ingredients must be 1-${MAX_INGREDIENTS} non-empty strings` });
        return;
    }

    try {
        const results = [];
        for (const ingredient of ingredients as string[]) {
            const query = jumboService.ingredientToQuery(ingredient);
            results.push({ ingredient, query, products: await jumboService.searchProducts(query) });
        }
        res.json(results);
    } catch (error) {
        handleError(error, res, 'Unable to search Jumbo');
    }
});

/**
 * @openapi
 * /jumbo/basket:
 *   post:
 *     summary: Add products to the Jumbo shopping cart
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [items]
 *             properties:
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required: [sku, quantity, unit]
 *                   properties:
 *                     sku:
 *                       type: string
 *                     quantity:
 *                       type: integer
 *                     unit:
 *                       type: string
 *     responses:
 *       200:
 *         description: Number of products added
 *       503:
 *         description: Jumbo credentials are not configured
 */
router.post('/basket', async (req: Request, res: Response) => {
    const { items } = req.body as { items?: unknown };
    const valid = Array.isArray(items) && items.length > 0 && items.length <= MAX_INGREDIENTS && items.every(item =>
        item && typeof item.sku === 'string' && item.sku
        && typeof item.unit === 'string' && item.unit
        && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 50);
    if (!valid) {
        res.status(400).json({ error: 'items must be 1-60 entries with sku, unit and an integer quantity of 1-50' });
        return;
    }

    try {
        const added = await jumboService.addToBasket(items as jumboService.JumboBasketItem[]);
        res.json({ added });
    } catch (error) {
        handleError(error, res, 'Unable to add products to the Jumbo cart');
    }
});

export default router;
