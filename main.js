const { app, BrowserWindow, ipcMain } = require('electron/main')
const path = require('path')
const database = require('./logic/database')
const { productManager, cartManager, salesManager } = require('./logic')

const createWindow = () => {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  })

  win.loadFile('view/index.html')
  // Setup IPC handler
  
}

function setupIpcHandlers() {
  // Product Manager handlers
  ipcMain.handle('productManager.getAll', async () => {
    return await productManager.getAll()
  })
  
  ipcMain.handle('productManager.getById', async (event, id) => {
    return await productManager.getById(id)
  })
  
  ipcMain.handle('productManager.create', async (event, data) => {
    return await productManager.create(data)
  })
  
  ipcMain.handle('productManager.update', async (event, id, data) => {
    return await productManager.update(id, data)
  })
  
  ipcMain.handle('productManager.delete', async (event, id) => {
    return await productManager.delete(id)
  })
  
  ipcMain.handle('productManager.updateQuantity', async (event, id, quantity) => {
    return await productManager.updateQuantity(id, quantity)
  })
  
  // Cart Manager handlers
  ipcMain.handle('cartManager.create', async () => {
    return await cartManager.create()
  })
  
  ipcMain.handle('cartManager.getById', async (event, id) => {
    return await cartManager.getById(id)
  })
  
  ipcMain.handle('cartManager.addItem', async (event, cartId, productId, quantity) => {
    return await cartManager.addItem(cartId, productId, quantity)
  })
  
  ipcMain.handle('cartManager.updateItemQuantity', async (event, cartId, productId, quantity) => {
    return await cartManager.updateItemQuantity(cartId, productId, quantity)
  })
  
  ipcMain.handle('cartManager.removeItem', async (event, cartId, productId) => {
    return await cartManager.removeItem(cartId, productId)
  })
  
  ipcMain.handle('cartManager.clearCart', async (event, cartId) => {
    return await cartManager.clearCart(cartId)
  })
  
  // Sales Manager handlers
  ipcMain.handle('salesManager.create', async (event, cartId, customerName, paymentMethod) => {
    return await salesManager.create(cartId, customerName, paymentMethod)
  })
  
  ipcMain.handle('salesManager.getById', async (event, id) => {
    return await salesManager.getById(id)
  })
  
  ipcMain.handle('salesManager.getAll', async (event, options) => {
    return await salesManager.getAll(options)
  })
  
  ipcMain.handle('salesManager.processReturn', async (event, saleId, returnItems, returnType, exchangeItems, reason) => {
    return await salesManager.processReturn(saleId, returnItems, returnType, exchangeItems, reason)
  })
  
  ipcMain.handle('salesManager.getSalesReport', async (event, options) => {
    return await salesManager.getSalesReport(options)
  })
  
  ipcMain.handle('salesManager.delete', async (event, id) => {
    return await salesManager.delete(id)
  })
}

app.whenReady().then(async () => {
  try {
    // Initialize database first
    await database.initialize()
    console.log('Database initialized successfully')
    
    createWindow()

    setupIpcHandlers()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
      }
    })
  } catch (error) {
    console.error('Failed to initialize app:', error)
    app.quit()
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})