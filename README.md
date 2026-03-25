# Tenant API

## Setup

```bash
git clone https://github.com/loarsaw/tenant-api
cd tenant-api
npm install
docker compose up -d
npm run dev
````

API will be available at:

```
http://localhost:PORT
```

---

## Authentication

### Tenant Routes

All tenant routes require this header:

```
Authorization: Bearer mta_<your_api_key>
```

You can get API keys from:

```
npm run db:seed
```

---

### Internal Routes

For internal endpoints (health/metrics), use:

```
Authorization: Bearer dev_internal_secret_change_in_prod
```

---

## Endpoints

### 1. Liveness (No Auth)

```
GET /ping
```

---

### 2. Users

| Method | Endpoint            | Access         |
| ------ | ------------------- | -------------- |
| GET    | /users              | owner + member |
| GET    | /users/:userId      | owner + member |
| POST   | /users/invite       | owner only     |
| PATCH  | /users/:userId/role | owner only     |
| DELETE | /users/:userId      | owner only     |

#### Invite User

```json
{
  "email": "newuser@example.com",
  "name": "New User",
  "role": "member"
}
```

#### Update Role

```json
{
  "role": "owner"
}
```

---

### 3. API Keys

| Method | Endpoint         | Access         |
| ------ | ---------------- | -------------- |
| GET    | /api-keys        | owner + member |
| POST   | /api-keys        | owner only     |
| POST   | /api-keys/rotate | owner only     |
| DELETE | /api-keys/:keyId | owner only     |

---

### 4. Audit

| Method | Endpoint      | Access     |
| ------ | ------------- | ---------- |
| GET    | /audit        | owner only |
| GET    | /audit/verify | owner only |

#### Optional Query Params

```
?cursor=<entryId>
&limit=20
&userId=<userId>
&action=USER_INVITED
&resourceType=user
&from=2024-01-01
&to=2024-12-31
```

#### Action Values

```
USER_INVITED
USER_ROLE_CHANGED
USER_DEACTIVATED
API_KEY_CREATED
API_KEY_ROTATED
API_KEY_REVOKED
```

---

### 5. Health (Internal Only)

```
GET /health
```

---

### 6. Metrics (Internal Only)

```
GET /metrics
GET /metrics/:tenantId
```

---

## Postman Setup

### Collection Variable

```
base_url = http://localhost:3000
```

### Environments

**Tenant Owner**

```
api_key = mta_<owner_key_from_seed>
```

**Tenant Member**

```
api_key = mta_<member_key_from_seed>
```

### Headers

Tenant routes:

```
Authorization: Bearer {{api_key}}
```

Internal routes:

```
Authorization: Bearer dev_internal_secret_change_in_prod
```

---

## Quick Test Order

```
1. GET  /ping
2. GET  /health
3. GET  /users
4. POST /users/invite
5. GET  /audit
6. POST /api-keys/rotate
7. GET  /audit
8. GET  /audit/verify
9. GET  /metrics
10. GET /api-keys
