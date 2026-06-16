# Backend Facture App

Backend Express minimal pour gerer les comptes, l'authentification JWT et le profil entreprise.

## Lancer

```bash
cp .env.example .env
npm install
npm run dev
```

Serveur par defaut: `http://localhost:4000`

## Routes

- `GET /health`
- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me` avec `Authorization: Bearer <token>`
- `PUT /companies/me` avec `Authorization: Bearer <token>`

Les donnees de developpement sont stockees dans `backend/data/db.json`, ignore par git.
