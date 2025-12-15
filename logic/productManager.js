/**
 * Product Manager
 * Handles all product-related database operations
 */

const database = require('./database');
const { validate } = require('../schema');
const { v4: uuidv4 } = require('uuid');

class ProductManager {
  /**
   * Create a new product
   * @param {Object} productData - Product data
   * @returns {Promise<Object>} Created product
   */
  async create(productData) {
    // Validate product data
    const validation = validate('product', productData);
    if (!validation.isValid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    // Generate ID if not provided
    const id = productData.id || `prod-${uuidv4()}`;
    const now = new Date().toISOString();

    const product = {
      id,
      name: productData.name,
      price: productData.price,
      description: productData.description || null,
      quantity: productData.quantity || 0,
      status: productData.status || this._calculateStatus(productData.quantity || 0),
      createdAt: productData.createdAt || now,
      updatedAt: now
    };

    try {
      await database.run(
        `INSERT INTO products (id, name, price, description, quantity, status, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          product.id,
          product.name,
          product.price,
          product.description,
          product.quantity,
          product.status,
          product.createdAt,
          product.updatedAt
        ]
      );

      return product;
    } catch (error) {
      if (error.message.includes('UNIQUE constraint')) {
        throw new Error(`Product with ID ${id} already exists`);
      }
      throw error;
    }
  }

  /**
   * Get a product by ID
   * @param {string} id - Product ID
   * @returns {Promise<Object|null>} Product or null if not found
   */
  async getById(id) {
    const product = await database.get(
      'SELECT * FROM products WHERE id = ?',
      [id]
    );
    return product;
  }

  /**
   * Get all products
   * @param {Object} options - Query options (filter, sort, limit, offset)
   * @returns {Promise<Array>} Array of products
   */
  async getAll(options = {}) {
    let query = 'SELECT * FROM products WHERE 1=1';
    const params = [];

    // Filter by status
    if (options.status) {
      query += ' AND status = ?';
      params.push(options.status);
    }

    // Search by name
    if (options.search) {
      query += ' AND name LIKE ?';
      params.push(`%${options.search}%`);
    }

    // Sort
    if (options.sortBy) {
      const sortOrder = options.sortOrder || 'ASC';
      query += ` ORDER BY ${options.sortBy} ${sortOrder}`;
    } else {
      query += ' ORDER BY name ASC';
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

    const products = await database.all(query, params);
    return products;
  }

  /**
   * Update a product
   * @param {string} id - Product ID
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object|null>} Updated product or null if not found
   */
  async update(id, updates) {
    // Check if product exists
    const existing = await this.getById(id);
    if (!existing) {
      return null;
    }

    // Build update query dynamically
    const fields = [];
    const values = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    if (updates.price !== undefined) {
      fields.push('price = ?');
      values.push(updates.price);
    }
    if (updates.description !== undefined) {
      fields.push('description = ?');
      values.push(updates.description);
    }
    if (updates.quantity !== undefined) {
      fields.push('quantity = ?');
      values.push(updates.quantity);
      // Recalculate status based on new quantity
      fields.push('status = ?');
      values.push(this._calculateStatus(updates.quantity));
    }
    if (updates.status !== undefined) {
      fields.push('status = ?');
      values.push(updates.status);
    }

    if (fields.length === 0) {
      return existing;
    }

    // Add updatedAt
    fields.push('updatedAt = ?');
    values.push(new Date().toISOString());
    values.push(id);

    const query = `UPDATE products SET ${fields.join(', ')} WHERE id = ?`;
    await database.run(query, values);

    return await this.getById(id);
  }

  /**
   * Delete a product
   * @param {string} id - Product ID
   * @returns {Promise<boolean>} True if deleted, false if not found
   */
  async delete(id) {
    const result = await database.run(
      'DELETE FROM products WHERE id = ?',
      [id]
    );
    return result.changes > 0;
  }

  /**
   * Update product quantity (for inventory management)
   * @param {string} id - Product ID
   * @param {number} quantity - New quantity
   * @returns {Promise<Object|null>} Updated product or null if not found
   */
  async updateQuantity(id, quantity) {
    if (quantity < 0) {
      throw new Error('Quantity cannot be negative');
    }
    return await this.update(id, { quantity });
  }

  /**
   * Decrement product quantity (when item is sold)
   * @param {string} id - Product ID
   * @param {number} amount - Amount to decrement
   * @returns {Promise<Object|null>} Updated product or null if not found
   */
  async decrementQuantity(id, amount) {
    const product = await this.getById(id);
    if (!product) {
      return null;
    }

    const newQuantity = Math.max(0, product.quantity - amount);
    return await this.update(id, { quantity: newQuantity });
  }

  /**
   * Increment product quantity (for restocking)
   * @param {string} id - Product ID
   * @param {number} amount - Amount to increment
   * @returns {Promise<Object|null>} Updated product or null if not found
   */
  async incrementQuantity(id, amount) {
    const product = await this.getById(id);
    if (!product) {
      return null;
    }

    const newQuantity = product.quantity + amount;
    return await this.update(id, { quantity: newQuantity });
  }

  /**
   * Get products by status
   * @param {string} status - Product status
   * @returns {Promise<Array>} Array of products
   */
  async getByStatus(status) {
    return await this.getAll({ status });
  }

  /**
   * Get low stock products
   * @param {number} threshold - Low stock threshold (default: 10)
   * @returns {Promise<Array>} Array of low stock products
   */
  async getLowStock(threshold = 10) {
    const products = await database.all(
      'SELECT * FROM products WHERE quantity <= ? AND status != ? ORDER BY quantity ASC',
      [threshold, 'discontinued']
    );
    return products;
  }

  /**
   * Calculate product status based on quantity
   * @private
   * @param {number} quantity - Product quantity
   * @returns {string} Status
   */
  _calculateStatus(quantity) {
    if (quantity === 0) {
      return 'out_of_stock';
    } else if (quantity <= 10) {
      return 'low_stock';
    } else {
      return 'in_stock';
    }
  }
}

module.exports = new ProductManager();
