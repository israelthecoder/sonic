# Sonic POS System - Data Schemas

This folder contains JSON Schema definitions for all data structures used in the Sonic POS System.

## Available Schemas

1. **product.schema.json** - Product information and details
2. **inventory.schema.json** - Inventory and stock management
3. **cart.schema.json** - Shopping cart structure
4. **transaction.schema.json** - Sales transactions and records
5. **personnel.schema.json** - User/personnel information
6. **sales-report.schema.json** - Sales reports and analytics

## Usage

### Importing Schemas

```javascript
// Import all schemas
const { schemas, getSchema, getAllSchemas } = require('./schema');

// Get a specific schema
const productSchema = getSchema('product');

// Get all schemas
const allSchemas = getAllSchemas();
```

### Validation

Basic validation is available through the index.js module:

```javascript
const { validate } = require('./schema');

const productData = {
  id: 'prod-001',
  name: 'Coca Cola',
  sku: 'CC-001',
  price: 150,
  currency: 'NGN'
};

const result = validate('product', productData);
if (result.isValid) {
  console.log('Data is valid');
} else {
  console.log('Validation errors:', result.errors);
}
```

### Full JSON Schema Validation

For complete validation, use a JSON Schema validator like [ajv](https://github.com/ajv-validator/ajv):

```javascript
const Ajv = require('ajv');
const ajv = new Ajv();
const { getSchema } = require('./schema');

const validate = ajv.compile(getSchema('product'));
const valid = validate(productData);

if (!valid) {
  console.log(validate.errors);
}
```

## Schema Structure

All schemas follow JSON Schema Draft 7 specification and include:
- Type definitions
- Required fields
- Validation rules (min/max, patterns, enums)
- Descriptions
- Default values where applicable

## Example Data

### Product
```json
{
  "id": "prod-001",
  "name": "Coca Cola",
  "sku": "CC-001",
  "price": 150,
  "currency": "NGN",
  "taxRate": 10,
  "isActive": true
}
```

### Inventory
```json
{
  "id": "inv-001",
  "productId": "prod-001",
  "quantity": 45,
  "lowStockThreshold": 10,
  "status": "in_stock"
}
```

### Transaction
```json
{
  "id": "txn-001",
  "transactionNumber": "TXN-20241215001",
  "type": "sale",
  "items": [...],
  "subtotal": 500,
  "tax": 50,
  "total": 550,
  "currency": "NGN",
  "paymentMethod": "cash",
  "paymentStatus": "completed"
}
```

## Notes

- All timestamps use ISO 8601 format (date-time)
- Currency codes follow ISO 4217 (3-letter codes)
- IDs should be unique and follow a consistent format
- All monetary values are numbers (not strings)
