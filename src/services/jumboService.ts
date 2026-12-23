import axios, { AxiosInstance } from 'axios';
import https from 'https';

const BASE_URL = 'https://mobileapi.jumbo.com/v17/';

export interface JumboProduct {
    sku: string;
    title: string;
    quantity: string;
    unit: string;
    price?: number;
    available: boolean;
}

export interface JumboBasketItem {
    sku: string;
    quantity: number;
    unit: string;
}

export class JumboNotConfiguredError extends Error {
    constructor() {
        super('Jumbo is not configured');
    }
}

// The mobile API does not answer on TLS 1.3
const client: AxiosInstance = axios.create({
    baseURL: BASE_URL,
    timeout: 15000,
    httpsAgent: new https.Agent({ maxVersion: 'TLSv1.2' }),
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'jumbo-wrapper' },
});

let token: string | undefined;

const login = async (): Promise<string> => {
    const username = process.env.JUMBO_EMAIL;
    const password = process.env.JUMBO_PASSWORD;
    if (!username || !password) throw new JumboNotConfiguredError();

    const response = await client.post('users/login', { username, password });
    const received = response.headers['x-jumbo-token'];
    if (typeof received !== 'string' || !received) {
        throw new Error('Jumbo login did not return a token');
    }
    token = received;
    return received;
};

const authorized = async <T>(request: (headers: Record<string, string>) => Promise<T>): Promise<T> => {
    try {
        return await request({ 'x-jumbo-token': token ?? await login() });
    } catch (error) {
        if (axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
            return request({ 'x-jumbo-token': await login() });
        }
        throw error;
    }
};

const UNIT_WORDS = 'kg|kilo|kilogram|g|gr|gram|mg|l|liter|dl|cl|ml|el|eetlepel|eetlepels|tl|theelepel|theelepels|stuks?|stuk|st|blik|blikje|blikjes|bos|bosje|bosjes|teen|tenen|takje|takjes|plak|plakken|snufje|scheutje|handvol|zakje|zakjes|pak|pakje|pakjes|potje|potjes|bakje|bakjes|cups?|tbsp|tsp|oz|lb|pieces?';

// "250 g knolselderij, in blokjes" -> "knolselderij"
export const ingredientToQuery = (ingredient: string): string => {
    const cleaned = ingredient
        .split(',')[0]
        .replace(/\([^)]*\)/g, ' ')
        .replace(/^[\s\d.,/½¼¾⅓⅔-]+/, '')
        .replace(new RegExp(`^(${UNIT_WORDS})\\b\\.?\\s*`, 'i'), '')
        .replace(/^(van|of|een)\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    return cleaned || ingredient.trim();
};

interface RawProduct {
    id?: string;
    title?: string;
    quantity?: string;
    available?: boolean;
    quantityOptions?: { unit?: string }[];
    prices?: { price?: { amount?: number } };
}

export const searchProducts = async (query: string, limit = 3): Promise<JumboProduct[]> => {
    const response = await authorized(headers => client.get<{ products?: { data?: RawProduct[] } }>('search', {
        headers,
        params: { q: query, offset: 0, limit },
    }));
    return (response.data.products?.data ?? [])
        .filter((product): product is RawProduct & { id: string; title: string } => !!product.id && !!product.title)
        .map(product => ({
            sku: product.id,
            title: product.title,
            quantity: product.quantity ?? '',
            unit: product.quantityOptions?.[0]?.unit ?? 'pieces',
            price: product.prices?.price?.amount,
            available: product.available !== false,
        }));
};

// The basket endpoint replaces all items, so merge with what is already in the cart
export const addToBasket = async (items: JumboBasketItem[]): Promise<number> => {
    const current = await authorized(headers => client.get<{ products?: JumboBasketItem[] }>('basket', { headers }));
    const merged = new Map<string, JumboBasketItem>();
    for (const item of [...(current.data.products ?? []), ...items]) {
        const existing = merged.get(item.sku);
        merged.set(item.sku, {
            sku: item.sku,
            unit: item.unit,
            quantity: (existing?.quantity ?? 0) + item.quantity,
        });
    }
    await authorized(headers => client.put('basket', {
        items: Array.from(merged.values()),
        vagueTerms: [],
    }, { headers }));
    return items.length;
};
