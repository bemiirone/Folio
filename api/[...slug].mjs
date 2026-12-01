import { createApp, errorHandler } from '../server/app.mjs';

const app = createApp();
app.use(errorHandler);

export default app;