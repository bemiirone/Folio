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

## Screenshot:

![Folio Dashboard](assets/folio-dash.png)

## Live Site:

[Folio Demo](https://folio.nsmultimedia.co.uk/)
