# Logic Module

This folder contains the business logic and data management layer for the Sonic POS System.

## Structure

- **database.js** - SQLite database connection and setup
- **productManager.js** - Product CRUD operations and inventory management
- **cartManager.js** - Shopping cart operations
- **index.js** - Main exports for all managers

## Database

The system uses SQLite for data storage. The database file is stored in:
- Electron: `app.getPath('userData')/sonic_pos.db`
- Node.js: `./data/sonic_pos.db`

### Tables

1. **products** - Product information
2. **carts** - Shopping cart headers
3. **cart_items** - Individual items in carts

## Usage

### Initialize Database

```javascript
const { database } = require('./logic');

// Initialize database (creates tables if they don't exist)
await database.initialize();
```

### Product Manager

```javascript
const { productManager } = require('./logic');

// Create a product
const product = await productManager.create({
  name: 'Coca Cola',
  price: 150,
  quantity: 45,
  description: 'Soft drink'
});

// Get product by ID
const product = await productManager.getById('prod-123');

// Get all products
const products = await productManager.getAll();

// Get products with filters
const lowStock = await productManager.getLowStock(10);
const inStock = await productManager.getByStatus('in_stock');

// Update product
await productManager.update('prod-123', {
  price: 200,
  quantity: 50
});

// Update quantity
await productManager.updateQuantity('prod-123', 100);
await productManager.incrementQuantity('prod-123', 10);
await productManager.decrementQuantity('prod-123', 5);

// Delete product
await productManager.delete('prod-123');
```

### Cart Manager

```javascript
const { cartManager } = require('./logic');

// Create a new cart
const cart = await cartManager.create();

// Get cart with items
const cart = await cartManager.getById('cart-123');

// Add item to cart
await cartManager.addItem('cart-123', 'prod-123', 2);

// Update item quantity
await cartManager.updateItemQuantity('cart-123', 'prod-123', 3);

// Remove item from cart
await cartManager.removeItem('cart-123', 'prod-123');

// Clear all items
await cartManager.clearCart('cart-123');

// Get all carts
const carts = await cartManager.getAll();

// Delete cart
await cartManager.delete('cart-123');
```

## Features

### Product Manager
- Full CRUD operations
- Inventory management (increment/decrement quantity)
- Automatic status calculation (in_stock, low_stock, out_of_stock)
- Search and filtering
- Low stock detection

### Cart Manager
- Cart creation and management
- Add/update/remove items
- Automatic total calculation (subtotal + 10% tax)
- Stock validation before adding items
- Item quantity management

## Notes

- All prices are stored as numbers (not strings)
- Cart totals automatically include 10% tax
- Product status is automatically calculated based on quantity:
  - `out_of_stock`: quantity = 0
  - `low_stock`: quantity <= 10
  - `in_stock`: quantity > 10
- Stock is validated when adding items to cart
- All timestamps use ISO 8601 format
