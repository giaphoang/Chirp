# Client/API Trust Establishment

## Problem

The original design let `client-user` and `client-admin` mint gRPC bearer tokens locally. Both apps imported the same JWT signing secret that the API used to validate tokens.

That created the wrong trust boundary:

- the API was treating the web apps as token issuers
- compromise of a web app server or disclosure of its config was enough to mint arbitrary API identities
- the client tier could self-assert `userId`, `username`, and `role` instead of presenting an API-issued credential

In practice, that meant the API could not distinguish between:

- a token it issued after validating credentials, and
- a token minted later by an upstream service that happened to know the shared secret

## Fix

The web apps now store the API-issued `sessionToken` inside their own server-side session cookie and replay that token to the API for authenticated gRPC calls.

New trust model:

1. User authenticates with the API.
2. API validates credentials and issues a signed `sessionToken`.
3. Web app stores that opaque API-issued token in its `httpOnly` session.
4. Subsequent server-side requests forward the stored token back to the API.
5. Only the API signs and validates API auth tokens.

## Security Effect

- Removes JWT signing authority from `client-user` and `client-admin`.
- Re-establishes the API as the sole trust anchor for authenticated identity and role claims.
- Limits a web-app compromise to theft or replay of existing session tokens instead of arbitrary token minting.

## Remaining Operational Requirement

The API signing secret still needs to be managed as a real secret in deployed environments. This change fixes the trust-establishment flaw by removing shared signing from clients, but secure secret rotation and environment-specific secret injection still matter.
