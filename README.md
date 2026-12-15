# Social Network API

[![CI](https://github.com/PHTMGatt/17-Social-Network-API/actions/workflows/ci.yml/badge.svg)](https://github.com/PHTMGatt/17-Social-Network-API/actions/workflows/ci.yml)

A REST API for a small social network: users, friend lists, short posts ("thoughts") and reactions. Built with TypeScript, Express, Mongoose and MongoDB.

<p align="center">
  <img src="https://raw.githubusercontent.com/PHTMGatt/12-React-Portfolio/main/src/assets/photos/Social%20Network%20API.png" width="900" alt="Illustration of the Social Network API: its routes and data models">
</p>

Solo coursework project by Bryen Gatt. It is an API only, with no front end, and it is not deployed. Walkthrough video: https://youtu.be/FxbeWo6EThA

## Run it

Needs Node.js 22 or newer and a MongoDB server.

```bash
git clone https://github.com/PHTMGatt/17-Social-Network-API.git
cd 17-Social-Network-API
npm install
npm start        # compiles, then serves http://localhost:3001
```

| Variable | Default |
|---|---|
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/socialNetworkDB` |
| `PORT` | `3001` |

`npm run seed` adds two users and one thought. **It deletes every existing user and thought first.**

## Endpoints

All routes are under `/api`.

| Resource | Routes |
|---|---|
| Users | `GET /users`, `POST /users`, `GET /users/:id`, `PUT /users/:id`, `DELETE /users/:id` |
| Friends | `POST /users/:userId/friends/:friendId`, `DELETE /users/:userId/friends/:friendId` |
| Thoughts | `GET /thoughts`, `POST /thoughts`, `GET /thoughts/:id`, `PUT /thoughts/:id`, `DELETE /thoughts/:id` |
| Reactions | `POST /thoughts/:thoughtId/reactions`, `DELETE /thoughts/:thoughtId/reactions/:reactionId` |

Try it:

```bash
curl -X POST http://localhost:3001/api/users \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","email":"alice@example.com"}'

curl -X POST http://localhost:3001/api/thoughts \
  -H "Content-Type: application/json" \
  -d '{"thoughtText":"Hello from Alice!","username":"alice","userId":"<alice _id>"}'
```

`GET /api/users/:id` fills in the user's thoughts and friends (ids, `__v` and the friend's own `thoughts` and `friends` lists left out here):

```json
{
  "username": "alice",
  "email": "alice@example.com",
  "thoughts": [
    {
      "thoughtText": "Hello from Alice!",
      "username": "alice",
      "createdAt": "12/13/2026, 10:12:40 PM",
      "reactions": [{ "reactionBody": "Nice one", "username": "bob", "createdAt": "12/13/2026, 10:15:02 PM" }],
      "reactionCount": 1
    }
  ],
  "friends": [{ "username": "bob", "email": "bob@example.com", "friendCount": 0 }],
  "friendCount": 1
}
```

Errors come back as JSON, never as a stack trace:

| Status | When |
|---|---|
| 400 | A malformed id or JSON body, or a field that fails validation (the reply names the field) |
| 404 | No user, thought or route there |
| 409 | The username or email is already taken (email ignores letter case) |
| 500 | Anything else, with the details in the server log only |

## Rules it keeps

- Deleting a user also deletes that user's thoughts and removes them from every friend list.
- A thought needs an existing owner, and deleting it removes it from that owner.
- A request can only set the fields listed for that route, so a `PUT` cannot replace a friend list or wipe reactions.
- Query operators such as `{"$ne": null}` in an id are refused.

There is **no login or permission check**: anyone who can reach the API can change anything. Keep it on your own machine.

## Test it

```bash
npm test
```

The tests start the real app against an in-memory MongoDB, so they never touch your database (the first run downloads a MongoDB binary). GitHub Actions runs them on every push to `main` and on every pull request into it.

## What I learned

- Modelling related data in MongoDB: references, a self-referencing friend list, subdocuments, virtuals and getters.
- Splitting an Express and TypeScript API into models, controllers and routes.
- Keeping references honest when something is deleted, which MongoDB does not do for you.
