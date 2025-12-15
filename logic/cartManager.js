/**
 * Cart Manager
 * Handles all cart-related database operations
 */

const database = require('./database');
const { validate } = require('../schema');
const { v4: uuidv4 } = require('uuid');
const productManager = require('./productManager');

class CartManager {
  /**
   * Create a new cart
   * @returns {Promise<Object>} Created cart
   */
  async create() {
    const id = `cart-${uuidv4()}`;
    const now = new Date().toISOString();

    const cart = {
      id,
      items: [],
      subtotal: 0,
      total: 0,
      createdAt: now,
      updatedAt: now
    };

    await database.run(
      `INSERT INTO carts (id, subtotal, total, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?)`,
      [cart.id, cart.subtotal, cart.total, cart.createdAt, cart.updatedAt]
    );

    return cart;
  }

  /**
   * Get a cart by ID with all items
   * @param {string} id - Cart ID
   * @returns {Promise<Object|null>} Cart with items or null if not found
   */
  async getById(id) {
    const cart = await database.get(
      'SELECT * FROM carts WHERE id = ?',
      [id]
    );

    if (!cart) {
      return null;
    }

    // Get cart items
    const items = await database.all(
      'SELECT * FROM cart_items WHERE cartId = ? ORDER BY id ASC',
      [id]
    );

    return {
      ...cart,
      items: items.map(item => ({
        productId: item.productId,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice
      }))
    };
  }

  /**
   * Add item to cart
   * @param {string} cartId - Cart ID
   * @param {string} productId - Product ID
   * @param {number} quantity - Quantity to add
   * @returns {Promise<Object>} Updated cart
   */
  async addItem(cartId, productId, quantity = 1) {
    if (quantity <= 0) {
      throw new Error('Quantity must be greater than 0');
    }

    // Get product
    const product = await productManager.getById(productId);
    if (!product) {
      throw new Error(`Product with ID ${productId} not found`);
    }

    // Check stock availability
    if (product.quantity < quantity) {
      throw new Error(`Insufficient stock. Available: ${product.quantity}, Requested: ${quantity}`);
    }

    // Get cart
    const cart = await this.getById(cartId);
    if (!cart) {
      throw new Error(`Cart with ID ${cartId} not found`);
    }

    // Check if item already exists in cart
    const existingItem = cart.items.find(item => item.productId === productId);

    let newQuantity;
    if (existingItem) {
      // Update existing item
      newQuantity = existingItem.quantity + quantity;
      if (product.quantity < newQuantity) {
        throw new Error(`Insufficient stock. Available: ${product.quantity}, Requested: ${newQuantity}`);
      }

      const unitPrice = product.price;
      const totalPrice = newQuantity * unitPrice;

      await database.run(
        `UPDATE cart_items 
         SET quantity = ?, unitPrice = ?, totalPrice = ?
         WHERE cartId = ? AND productId = ?`,
        [newQuantity, unitPrice, totalPrice, cartId, productId]
      );
    } else {
      // Add new item
      newQuantity = quantity;
      const unitPrice = product.price;
      const totalPrice = newQuantity * unitPrice;

      await database.run(
        `INSERT INTO cart_items (cartId, productId, name, quantity, unitPrice, totalPrice)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [cartId, productId, product.name, newQuantity, unitPrice, totalPrice]
      );
    }

    // Recalculate cart totals
    return await this._recalculateTotals(cartId);
  }

  /**
   * Update item quantity in cart
   * @param {string} cartId - Cart ID
   * @param {string} productId - Product ID
   * @param {number} quantity - New quantity
   * @returns {Promise<Object>} Updated cart
   */
  async updateItemQuantity(cartId, productId, quantity) {
    if (quantity <= 0) {
      // Remove item if quantity is 0 or less
      return await this.removeItem(cartId, productId);
    }

    // Get product
    const product = await productManager.getById(productId);
    if (!product) {
      throw new Error(`Product with ID ${productId} not found`);
    }

    // Check stock availability
    if (product.quantity < quantity) {
      throw new Error(`Insufficient stock. Available: ${product.quantity}, Requested: ${quantity}`);
    }

    // Get cart
    const cart = await this.getById(cartId);
    if (!cart) {
      throw new Error(`Cart with ID ${cartId} not found`);
    }

    // Check if item exists
    const existingItem = cart.items.find(item => item.productId === productId);
    if (!existingItem) {
      throw new Error(`Item with product ID ${productId} not found in cart`);
    }

    const unitPrice = product.price;
    const totalPrice = quantity * unitPrice;

    await database.run(
      `UPDATE cart_items 
       SET quantity = ?, unitPrice = ?, totalPrice = ?
       WHERE cartId = ? AND productId = ?`,
      [quantity, unitPrice, totalPrice, cartId, productId]
    );

    // Recalculate cart totals
    return await this._recalculateTotals(cartId);
  }

  /**
   * Remove item from cart
   * @param {string} cartId - Cart ID
   * @param {string} productId - Product ID
   * @returns {Promise<Object>} Updated cart
   */
  async removeItem(cartId, productId) {
    await database.run(
      'DELETE FROM cart_items WHERE cartId = ? AND productId = ?',
      [cartId, productId]
    );

    // Recalculate cart totals
    return await this._recalculateTotals(cartId);
  }

  /**
   * Clear all items from cart
   * @param {string} cartId - Cart ID
   * @returns {Promise<Object>} Updated cart
   */
  async clearCart(cartId) {
    await database.run(
      'DELETE FROM cart_items WHERE cartId = ?',
      [cartId]
    );

    // Recalculate cart totals
    return await this._recalculateTotals(cartId);
  }

  /**
   * Delete a cart
   * @param {string} id - Cart ID
   * @returns {Promise<boolean>} True if deleted, false if not found
   */
  async delete(id) {
    const result = await database.run(
      'DELETE FROM carts WHERE id = ?',
      [id]
    );
    return result.changes > 0;
  }

  /**
   * Get all carts
   * @param {Object} options - Query options
   * @returns {Promise<Array>} Array of carts
   */
  async getAll(options = {}) {
    let query = 'SELECT * FROM carts WHERE 1=1';
    const params = [];

    // Sort
    if (options.sortBy) {
      const sortOrder = options.sortOrder || 'DESC';
      query += ` ORDER BY ${options.sortBy} ${sortOrder}`;
    } else {
      query += ' ORDER BY createdAt DESC';
    }

    // Limit and offset
    if (options.limit) {
      query += ' LIMIT ?';
      params.push(options.limit);
      if (options.offset) {
        query += ' OFFSET ?';
        params.push(options.offset);
      }
    }

    const carts = await database.all(query, params);
    
    // Load items for each cart
    const cartsWithItems = await Promise.all(
      carts.map(cart => this.getById(cart.id))
    );

    return cartsWithItems;
  }

  /**
   * Recalculate cart totals (subtotal and total with tax)
   * @private
   * @param {string} cartId - Cart ID
   * @returns {Promise<Object>} Updated cart
   */
  async _recalculateTotals(cartId) {
    // Get all items
    const items = await database.all(
      'SELECT * FROM cart_items WHERE cartId = ?',
      [cartId]
    );

    // Calculate subtotal
    const subtotal = items.reduce((sum, item) => sum + item.totalPrice, 0);

    // Calculate total with 10% tax
    const taxRate = 0.10;
    const tax = subtotal * taxRate;
    const total = subtotal + tax;

    // Update cart
    const now = new Date().toISOString();
    await database.run(
      'UPDATE carts SET subtotal = ?, total = ?, updatedAt = ? WHERE id = ?',
      [subtotal, total, now, cartId]
    );

    // Return updated cart
    return await this.getById(cartId);
  }
}

module.exports = new CartManager();
