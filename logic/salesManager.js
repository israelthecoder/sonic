/**
 * Sales Manager
 * Handles all sales-related database operations including returns and exchanges
 */

const database = require('./database');
const { validate } = require('../schema');
const { v4: uuidv4 } = require('uuid');
const productManager = require('./productManager');
const cartManager = require('./cartManager');

class SalesManager {
  /**
   * Create a new sale from a cart
   * @param {string} cartId - Cart ID to convert to sale
   * @param {string} customerName - Customer name (optional)
   * @param {string} paymentMethod - Payment method (default: 'cash')
   * @returns {Promise<Object>} Created sale
   */
  async create(cartId, customerName = null, paymentMethod = 'cash') {
    // Get cart with items
    const cart = await cartManager.getById(cartId);
    if (!cart) {
      throw new Error(`Cart with ID ${cartId} not found`);
    }

    if (cart.items.length === 0) {
      throw new Error('Cannot create sale from empty cart');
    }

    // Generate sale ID
    const saleId = `sale-${uuidv4()}`;
    const now = new Date().toISOString();

    // Calculate tax (10%)
    const taxRate = 0.10;
    const tax = cart.subtotal * taxRate;

    const sale = {
      id: saleId,
      cartId,
      customerName,
      subtotal: cart.subtotal,
      tax,
      total: cart.total,
      paymentMethod,
      status: 'completed',
      createdAt: now,
      updatedAt: now
    };

    // Validate sale data
    const validation = validate('sale', sale);
    if (!validation.isValid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    try {
      // Start transaction
      await database.run('BEGIN TRANSACTION');

      // Create sale record
      await database.run(
        `INSERT INTO sales (id, cartId, customerName, subtotal, tax, total, paymentMethod, status, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [sale.id, sale.cartId, sale.customerName, sale.subtotal, sale.tax, sale.total, sale.paymentMethod, sale.status, sale.createdAt, sale.updatedAt]
      );

      // Create sale items and update inventory
      for (const item of cart.items) {
        // Create sale item
        await database.run(
          `INSERT INTO sale_items (saleId, productId, name, quantity, unitPrice, totalPrice, returnedQuantity)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [sale.id, item.productId, item.name, item.quantity, item.unitPrice, item.totalPrice, 0]
        );

        // Decrease product quantity
        await productManager.decrementQuantity(item.productId, item.quantity);
      }

      // Clear the cart
      await cartManager.clearCart(cartId);

      // Commit transaction
      await database.run('COMMIT');

      return sale;
    } catch (error) {
      await database.run('ROLLBACK');
      throw error;
    }
  }

  /**
   * Get a sale by ID with all items
   * @param {string} id - Sale ID
   * @returns {Promise<Object|null>} Sale with items or null if not found
   */
  async getById(id) {
    const sale = await database.get(
      'SELECT * FROM sales WHERE id = ?',
      [id]
    );

    if (!sale) {
      return null;
    }

    // Get sale items
    const items = await database.all(
      'SELECT * FROM sale_items WHERE saleId = ? ORDER BY id ASC',
      [id]
    );

    // Get returns for this sale
    const returns = await database.all(
      'SELECT * FROM sale_returns WHERE saleId = ? ORDER BY createdAt DESC',
      [id]
    );

    return {
      ...sale,
      items: items.map(item => ({
        id: item.id,
        productId: item.productId,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
        returnedQuantity: item.returnedQuantity,
        remainingQuantity: item.quantity - item.returnedQuantity
      })),
      returns
    };
  }

  /**
   * Get all sales with optional filtering
   * @param {Object} options - Query options
   * @returns {Promise<Array>} Array of sales
   */
  async getAll(options = {}) {
    let query = 'SELECT * FROM sales WHERE 1=1';
    const params = [];

    // Filter by status
    if (options.status) {
      query += ' AND status = ?';
      params.push(options.status);
    }

    // Filter by date range
    if (options.startDate) {
      query += ' AND createdAt >= ?';
      params.push(options.startDate);
    }
    if (options.endDate) {
      query += ' AND createdAt <= ?';
      params.push(options.endDate);
    }

    // Filter by customer name
    if (options.customerName) {
      query += ' AND customerName LIKE ?';
      params.push(`%${options.customerName}%`);
    }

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

    const sales = await database.all(query, params);
    
    // Load items for each sale
    const salesWithItems = await Promise.all(
      sales.map(sale => this.getById(sale.id))
    );

    return salesWithItems;
  }

  /**
   * Process a return or exchange
   * @param {string} saleId - Original sale ID
   * @param {Array} returnItems - Items to return [{saleItemId, quantity}]
   * @param {string} returnType - Type: 'return', 'exchange', 'cash_refund'
   * @param {Array} exchangeItems - Items for exchange (only for exchange type) [{productId, quantity}]
   * @param {string} reason - Return reason
   * @returns {Promise<Object>} Return record
   */
  async processReturn(saleId, returnItems, returnType = 'return', exchangeItems = [], reason = null) {
    // Validate original sale
    const sale = await this.getById(saleId);
    if (!sale) {
      throw new Error(`Sale with ID ${saleId} not found`);
    }

    if (sale.status === 'returned') {
      throw new Error('This sale has already been fully returned');
    }

    // Validate return items
    for (const returnItem of returnItems) {
      const saleItem = sale.items.find(item => item.id === returnItem.saleItemId);
      if (!saleItem) {
        throw new Error(`Sale item with ID ${returnItem.saleItemId} not found`);
      }
      if (returnItem.quantity > saleItem.remainingQuantity) {
        throw new Error(`Cannot return more than remaining quantity for item ${saleItem.name}`);
      }
    }

    // Calculate return amounts
    let totalReturnAmount = 0;
    for (const returnItem of returnItems) {
      const saleItem = sale.items.find(item => item.id === returnItem.saleItemId);
      totalReturnAmount += (saleItem.unitPrice * returnItem.quantity);
    }

    // Calculate exchange amounts if applicable
    let totalExchangeAmount = 0;
    if (returnType === 'exchange') {
      for (const exchangeItem of exchangeItems) {
        const product = await productManager.getById(exchangeItem.productId);
        if (!product) {
          throw new Error(`Product with ID ${exchangeItem.productId} not found`);
        }
        if (product.quantity < exchangeItem.quantity) {
          throw new Error(`Insufficient stock for product ${product.name}`);
        }
        totalExchangeAmount += (product.price * exchangeItem.quantity);
      }
    }

    const refundAmount = totalReturnAmount - totalExchangeAmount;
    const adjustedTotal = sale.total - totalReturnAmount + totalExchangeAmount;

    // Create return record
    const returnId = `return-${uuidv4()}`;
    const now = new Date().toISOString();

    const returnRecord = {
      id: returnId,
      saleId,
      reason,
      returnType,
      originalTotal: sale.total,
      adjustedTotal,
      refundAmount,
      createdAt: now
    };

    // Validate return data
    const validation = validate('sale_return', returnRecord);
    if (!validation.isValid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    try {
      await database.run('BEGIN TRANSACTION');

      // Create return record
      await database.run(
        `INSERT INTO sale_returns (id, saleId, reason, returnType, originalTotal, adjustedTotal, refundAmount, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [returnRecord.id, returnRecord.saleId, returnRecord.reason, returnRecord.returnType, returnRecord.originalTotal, returnRecord.adjustedTotal, returnRecord.refundAmount, returnRecord.createdAt]
      );

      // Process return items
      for (const returnItem of returnItems) {
        const saleItem = sale.items.find(item => item.id === returnItem.saleItemId);
        
        // Create return item record
        await database.run(
          `INSERT INTO sale_return_items (returnId, saleItemId, productId, name, quantity, unitPrice, totalPrice)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [returnId, returnItem.saleItemId, saleItem.productId, saleItem.name, returnItem.quantity, saleItem.unitPrice, saleItem.unitPrice * returnItem.quantity]
        );

        // Update sale item returned quantity
        await database.run(
          `UPDATE sale_items SET returnedQuantity = returnedQuantity + ? WHERE id = ?`,
          [returnItem.quantity, returnItem.saleItemId]
        );

        // Return items to inventory
        await productManager.incrementQuantity(saleItem.productId, returnItem.quantity);
      }

      // Process exchange items if applicable
      if (returnType === 'exchange') {
        for (const exchangeItem of exchangeItems) {
          const product = await productManager.getById(exchangeItem.productId);
          
          // Decrease inventory for exchange items
          await productManager.decrementQuantity(exchangeItem.productId, exchangeItem.quantity);
        }
      }

      // Update sale status
      const totalReturned = await database.get(
        'SELECT SUM(si.quantity) as totalQuantity, SUM(si.returnedQuantity) as totalReturned FROM sale_items si WHERE si.saleId = ?',
        [saleId]
      );

      if (totalReturned.totalReturned >= totalReturned.totalQuantity) {
        await database.run(
          'UPDATE sales SET status = ?, updatedAt = ? WHERE id = ?',
          ['returned', now, saleId]
        );
      } else {
        await database.run(
          'UPDATE sales SET status = ?, updatedAt = ? WHERE id = ?',
          ['partially_returned', now, saleId]
        );
      }

      await database.run('COMMIT');

      return returnRecord;
    } catch (error) {
      await database.run('ROLLBACK');
      throw error;
    }
  }

  /**
   * Get sales report with product performance
   * @param {Object} options - Report options (startDate, endDate)
   * @returns {Promise<Object>} Sales report
   */
  async getSalesReport(options = {}) {
    const { startDate, endDate } = options;
    
    let dateFilter = '';
    const params = [];
    
    if (startDate) {
      dateFilter += ' AND s.createdAt >= ?';
      params.push(startDate);
    }
    if (endDate) {
      dateFilter += ' AND s.createdAt <= ?';
      params.push(endDate);
    }

    // Get total sales and transactions
    const salesSummary = await database.get(
      `SELECT 
        COUNT(*) as totalTransactions,
        SUM(s.total) as totalSales,
        AVG(s.total) as averageSaleAmount
       FROM sales s 
       WHERE s.status != 'returned' ${dateFilter}`,
      params
    );

    // Get product performance
    const productPerformance = await database.all(
      `SELECT 
        si.productId,
        si.name as productName,
        SUM(si.quantity) as totalQuantitySold,
        SUM(si.totalPrice) as totalRevenue,
        COUNT(DISTINCT si.saleId) as timesSold
       FROM sale_items si
       JOIN sales s ON si.saleId = s.id
       WHERE s.status != 'returned' ${dateFilter}
       GROUP BY si.productId, si.name
       ORDER BY totalRevenue DESC`,
      params
    );

    return {
      totalSales: salesSummary.totalSales || 0,
      totalTransactions: salesSummary.totalTransactions || 0,
      averageSaleAmount: salesSummary.averageSaleAmount || 0,
      dateRange: {
        startDate: startDate || null,
        endDate: endDate || null
      },
      productPerformance: productPerformance.map(item => ({
        productId: item.productId,
        productName: item.productName,
        totalQuantitySold: item.totalQuantitySold,
        totalRevenue: item.totalRevenue,
        timesSold: item.timesSold
      }))
    };
  }

  /**
   * Delete a sale (admin function)
   * @param {string} id - Sale ID
   * @returns {Promise<boolean>} True if deleted, false if not found
   */
  async delete(id) {
    try {
      await database.run('BEGIN TRANSACTION');

      // Get sale items to restore inventory
      const saleItems = await database.all(
        'SELECT * FROM sale_items WHERE saleId = ?',
        [id]
      );

      // Restore inventory
      for (const item of saleItems) {
        await productManager.incrementQuantity(item.productId, item.quantity);
      }

      // Delete sale items
      await database.run('DELETE FROM sale_items WHERE saleId = ?', [id]);

      // Delete sale
      const result = await database.run('DELETE FROM sales WHERE id = ?', [id]);

      await database.run('COMMIT');
      return result.changes > 0;
    } catch (error) {
      await database.run('ROLLBACK');
      throw error;
    }
  }
}

module.exports = new SalesManager();