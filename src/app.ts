/* eslint-disable no-console */
import express from 'express';
import dotenv from 'dotenv';

dotenv.config();
import mongoose, { ConnectOptions } from 'mongoose';
import recipeRoutes from './routes/recipeRoutes';
import scrapeRoutes from './routes/scrapeRoutes';
import { cert, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './Types';
import profileRoutes from './routes/profileRoutes';
import dateLinkRoutes from './routes/dateLinkRoutes';
import recipeRatingRoutes from './routes/recipeRatingRoutes';
import path from 'path';
import fs from 'fs';
import swaggerUi from 'swagger-ui-express';


const app = express();

const requiredEnv = (name: string): string => {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }
    return value;
};

const serviceAccount = {
    type: 'service_account',
    project_id: requiredEnv('FIREBASE_PROJECT_ID'),
    private_key_id: requiredEnv('FIREBASE_PRIVATE_KEY_ID'),
    private_key: requiredEnv('FIREBASE_PRIVATE_KEY').replace(/\\n/g, '\n'),
    client_email: requiredEnv('FIREBASE_CLIENT_EMAIL'),
    client_id: requiredEnv('FIREBASE_CLIENT_ID'),
    auth_uri: requiredEnv('FIREBASE_AUTH_URI'),
    token_uri: requiredEnv('FIREBASE_TOKEN_URI'),
    auth_provider_x509_cert_url: requiredEnv('FIREBASE_AUTH_PROVIDER_X509_CERT_URL'),
    client_x509_cert_url: requiredEnv('FIREBASE_CLIENT_X509_CERT_URL')
};
initializeApp({
    credential: cert(serviceAccount as ServiceAccount),
});

export const authenticate = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<void | express.Response<any, Record<string, any>>> => {
    if (req.path === '/calendar/ical') {
        return next();
    }

    const token = req.headers.authorization?.split('Bearer ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    try {
        const decodedToken = await getAuth().verifyIdToken(token);
        req.user = decodedToken; // Attach decoded token to `req.user`
        return next(); // Proceed to the next middleware or route handler
    } catch {
        return res.status(401).json({ error: 'Unauthorized' });
    }
};

app.use((req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    authenticate(req, res, next).catch(next);
});
const port = process.env.PORT ? parseInt(process.env.PORT) : 3000;
const mongoURI = requiredEnv('MONGODB_URI');
const options: ConnectOptions = {
    dbName: 'receptenApi'
}
mongoose.connect(mongoURI, options)
    .then(() => console.log('MongoDB connected'))
    .catch((err) => console.error('MongoDB connection error:', err));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Connect to the database
app.use('/recipes', recipeRoutes);
app.use('/scrape', scrapeRoutes);
app.use('/profile', profileRoutes);
app.use('/calendar', dateLinkRoutes)
app.use('/ratings', recipeRatingRoutes);

import leftoverRoutes from './routes/leftoverRoutes';
app.use('/leftovers', leftoverRoutes);

import jumboRoutes from './routes/jumboRoutes';
app.use('/jumbo', jumboRoutes);

// Serve API docs using swagger-ui-express if openapi.json exists
const openapiPath = path.join(process.cwd(), 'openapi.json');
if (fs.existsSync(openapiPath)) {
    const openapi = JSON.parse(fs.readFileSync(openapiPath, 'utf8'));
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
}

app.listen(port, () => {
    console.log(`Server is running at http://localhost:${port}`);
});
