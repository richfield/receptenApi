import * as cheerio from 'cheerio';
import { RecipeData } from '../Types';

const cleanText = (text: string): string => text.replace(/\s+/g, ' ').trim();

export function parseArticleRecipe(html: string, url: string): RecipeData {
    const $ = cheerio.load(html);
    const ingredientHeading = $('h2, h3').filter((_, element) =>
        /dit heb je nodig/i.test($(element).text())
    ).first();
    const instructionHeading = $('h2, h3').filter((_, element) =>
        /zo maak je het/i.test($(element).text())
    ).first();

    const ingredients: string[] = [];
    ingredientHeading.nextUntil('h2, h3').filter('p').each((_, element) => {
        const paragraph = $(element).clone();
        const label = cleanText(paragraph.find('strong').first().text());
        if (/nog meer nodig/i.test(label)) return;
        paragraph.find('br').replaceWith('\n');
        const lines = paragraph.text().split('\n').map(cleanText).filter(Boolean);
        if (lines.length < 2) return;
        if (label && lines[0].startsWith(label)) {
            lines[0] = lines[0].slice(label.length).trim();
        }
        ingredients.push(...lines.filter(line => /^\d/.test(line)));
    });

    const instructions: NonNullable<RecipeData['recipeInstructions']> = [];
    let finished = false;
    instructionHeading.nextUntil('h2, h3').filter('p').each((_, element) => {
        if (finished) return;
        const paragraph = $(element);
        const text = cleanText(paragraph.text());
        if (!text) return;
        if (text.startsWith('*')) {
            finished = true;
            return;
        }
        instructions.push({ '@type': 'HowToStep', name: text, text });
    });

    const name = cleanText($('h1').first().text());
    if (!name || ingredients.length === 0 || instructions.length === 0) {
        throw new Error('Unable to extract ingredients and instructions from the article');
    }

    const image = $('meta[property="og:image"]').first().attr('content');
    return {
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        name,
        url,
        description: $('meta[property="og:description"]').first().attr('content'),
        images: image ? [new URL(image, url).href] : [],
        recipeIngredient: ingredients,
        recipeInstructions: instructions,
    };
}
