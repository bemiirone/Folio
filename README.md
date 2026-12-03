# Folio

Folio is a MongoDB-backed document studio. Create collections, define the
fields each collection needs, then file, search, filter, sort, star, duplicate,
and delete documents using a responsive card-based workspace.

Collections are flexible: a schema can include text, long text, number, date,
select, tags, toggle, and email fields. The schema drives both the document
editor and the live preview in Schema Studio.

## Tech stack

- **Angular 21** with standalone components, signals, `OnPush`, and zoneless
  change detection
- **NgRx SignalStore** for shared collection and document state, with entity
  helpers and devtools
- **Angular Reactive Forms** for collection, schema, and generated document
  forms
- **RxJS** for HTTP streams, debouncing, polling, and cancellable loads
- **Express 5** for the API
- **MongoDB** with the official Node.js driver for persistent collection and
  document storage
- **Vercel** for serverless API and frontend deployment
- **Tailwind CSS 4** for utility styling and the custom visual theme
- **TypeScript 5.9**, **Vitest 4**, and **Node.js** for development and tests

## How it works

```mermaid
flowchart LR
  Components[Angular UI] --> Stores[Signal stores]
  Stores --> ApiService[ApiService]
  ApiService --> Express[Express API]
  Express --> MongoDriver[MongoDB Node.js driver]
  MongoDriver --> MongoDB[(MongoDB database\ncollections + documents)]
  Components --> Preferences[(Browser localStorage\nsaved collection views)]
```

The Angular app communicates with the API through `ApiService`. The
`CollectionsStore` and `DocumentsStore` own shared client state and apply
optimistic updates for common mutations, rolling them back if a request fails.
The Express API validates requests and persists collection and document records
in separate MongoDB collections. Browser `localStorage` is used separately for
per-collection sort, starred-filter, and tag preferences—not for document data.
The API connects using `MONGODB_URI`; `MONGODB_DB` selects the database and
defaults to `folio`.

The global header provides cross-collection search and API status. Search
results navigate to the correct collection and can open a document directly.
The workspace provides collection navigation, document cards, bulk actions,
an editor drawer, and Schema Studio. Delete actions offer undo through toasts.

For the detailed component map, data model, state ownership, API routes, and
request flows, see [ARCHITECTURE.md](./ARCHITECTURE.md).

## Run locally

Install dependencies and configure the MongoDB connection in a root `.env`
file (do not commit credentials):

```dotenv
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<database>
MONGODB_DB=folio
```

Then start both the API and Angular development server:

```bash
npm install
npm run start
```

Open [http://localhost:4200](http://localhost:4200). The Angular dev server
proxies `/api` requests to the local API at `http://localhost:3000`.

To run only the API alongside another frontend process:

```bash
npm run api
```

The API requires a reachable MongoDB instance and `MONGODB_URI`; it does not
silently fall back to local-file storage. `MONGODB_DB` is optional. If the
database is empty, use **Reset demo data** in the app (or `POST /api/reset`) to
populate it with sample collections and documents.

For Vercel deployment, configure `MONGODB_URI` and optionally `MONGODB_DB` as
project environment variables. The API function is exposed through
`api/index.mjs`; the Angular build is served from `dist/folio/browser`.

## Useful commands

| Command | Description |
| --- | --- |
| `npm run start` | Start the API and Angular development server together. |
| `npm run api` | Start only the Express API. |
| `npm run build` | Create the optimized Angular build in `dist/folio/browser`. |
| `npm run watch` | Build continuously in development mode. |
| `npm test` | Run the Angular test suite. |
| `npm run serve:dist` | Build the frontend, then serve it and the API from Express. |

## Live Site:

[Folio Demo](https://folio.nsmultimedia.co.uk/)
