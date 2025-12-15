console.log("hello world");
let productManager, cartManager, salesManager;

try {
  // Use the exposed API from preload script
  if (
    window.electronAPI &&
    window.electronAPI.productManager &&
    window.electronAPI.cartManager &&
    window.electronAPI.salesManager
  ) {
    productManager = window.electronAPI.productManager;
    console.log(productManager);
    cartManager = window.electronAPI.cartManager;
    salesManager = window.electronAPI.salesManager;
    console.log("Logic modules loaded successfully via electronAPI");
  } else {
    throw new Error("electronAPI not available");
  }
} catch (error) {
  console.error("Failed to load logic modules:", error);
  console.error("electronAPI available:", !!window.electronAPI);
}
// Global state
let currentCart = null;
let products = [];

// Sidebar toggle functionality
document.addEventListener("DOMContentLoaded", function () {
  const hamburgerBtns = document.querySelectorAll(".hamburger-btn");
  const sidebar = document.querySelector(".sidebar");
  const sidebarOverlay = document.getElementById("sidebarOverlay");
  const navItems = document.querySelectorAll(".nav-item");
  const pages = document.querySelectorAll(".page-content");

  // Function to toggle sidebar
  function toggleSidebar() {
    sidebar.classList.toggle("closed");
    if (sidebarOverlay) {
      if (sidebar.classList.contains("closed")) {
        sidebarOverlay.classList.remove("active");
      } else {
        sidebarOverlay.classList.add("active");
      }
    }
  }

  // Toggle sidebar for all hamburger buttons
  hamburgerBtns.forEach((btn) => {
    btn.addEventListener("click", function () {
      toggleSidebar();
    });
  });

  // Close sidebar when clicking overlay
  if (sidebarOverlay) {
    sidebarOverlay.addEventListener("click", function () {
      if (!sidebar.classList.contains("closed")) {
        toggleSidebar();
      }
    });
  }

  // Close sidebar when clicking nav items on mobile
  navItems.forEach((item) => {
    item.addEventListener("click", function () {
      if (window.innerWidth <= 768 && !sidebar.classList.contains("closed")) {
        toggleSidebar();
      }
    });
  });

  // Initialize sidebar state based on screen size
  function initSidebarState() {
    if (window.innerWidth <= 768) {
      sidebar.classList.add("closed");
    } else {
      sidebar.classList.remove("closed");
    }
  }

  // Initialize on load
  initSidebarState();

  // Initialize application
  initializeApp();

  // Handle window resize
  let resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (window.innerWidth > 768) {
        sidebar.classList.remove("closed");
        if (sidebarOverlay) {
          sidebarOverlay.classList.remove("active");
        }
      } else {
        if (!sidebar.classList.contains("closed")) {
          sidebar.classList.add("closed");
        }
      }
    }, 250);
  });

  // Page navigation
  navItems.forEach((item) => {
    item.addEventListener("click", function (e) {
      e.preventDefault();

      // Remove active class from all nav items
      navItems.forEach((nav) => nav.classList.remove("active"));

      // Add active class to clicked item
      this.classList.add("active");

      // Hide all pages
      pages.forEach((page) => page.classList.remove("active"));

      // Show selected page
      const pageId = this.getAttribute("data-page");
      const targetPage = document.getElementById(pageId + "-page");
      if (targetPage) {
        targetPage.classList.add("active");
      }
    });
  });

  // Initialize application
  async function initializeApp() {
    try {
      console.log("Starting app initialization...");

      // Check if productManager is available
      if (!productManager) {
        throw new Error("productManager is not available");
      }

      // Load products from database
      console.log("Loading products from database...");
      products = await productManager.getAll();
      console.log("Loaded products:", products);

      // Check if cartManager is available
      if (!cartManager) {
        throw new Error("cartManager is not available");
      }

      // Check if salesManager is available
      if (!salesManager) {
        throw new Error("salesManager is not available");
      }

      // Create or load cart
      const cartId = localStorage.getItem("currentCartId");
      if (cartId) {
        console.log("Loading existing cart:", cartId);
        currentCart = await cartManager.getById(cartId);
        if (!currentCart) {
          console.log("Cart not found, creating new one...");
          currentCart = await cartManager.create();
          localStorage.setItem("currentCartId", currentCart.id);
        }
      } else {
        console.log("No cart ID found, creating new cart...");
        currentCart = await cartManager.create();
        localStorage.setItem("currentCartId", currentCart.id);
      }

      console.log("Current cart:", currentCart);

      // Render products
      renderProducts();

      // Update cart display
      updateCartDisplay();

      // Setup event listeners
      setupEventListeners();

      console.log("App initialization completed successfully");
    } catch (error) {
      console.error("Failed to initialize app:", error);
      console.error("Error details:", error.message);
      console.error("Stack trace:", error.stack);
      showError("Failed to load application data: " + error.message);
    }
  }

  // Render products in POS page
  function renderProducts(searchTerm = "") {
    const productsGrid = document.getElementById("productsGrid");
    if (!productsGrid) return;

    let filteredProducts = products;

    // Filter by search term
    if (searchTerm) {
      filteredProducts = products.filter((product) =>
        product.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Clear existing products
    productsGrid.innerHTML = "";

    // Render each product
    filteredProducts.forEach((product) => {
      const productCard = createProductCard(product);
      productsGrid.appendChild(productCard);
    });
  }

  // Create product card element
  function createProductCard(product) {
    const card = document.createElement("div");
    card.className = "product-card";
    card.dataset.productId = product.id;

    // Determine status class
    let statusClass = "";
    if (product.status === "out_of_stock") {
      statusClass = "out-of-stock";
    } else if (product.status === "low_stock") {
      statusClass = "low-stock";
    }

    card.innerHTML = `
            <div class="product-name">${product.name}</div>
            <div class="product-price">₦${product.price.toFixed(2)}</div>
            ${
              product.quantity <= 10
                ? `<div class="product-stock">Stock: ${product.quantity}</div>`
                : ""
            }
        `;

    // Add click handler
    card.addEventListener("click", () => addToCart(product));

    // Disable if out of stock
    if (product.status === "out_of_stock") {
      card.classList.add("disabled");
      card.style.opacity = "0.5";
      card.style.cursor = "not-allowed";
    }

    return card;
  }

  // Add product to cart
  async function addToCart(product) {
    if (!currentCart) {
      showError("Cart not initialized");
      return;
    }

    try {
      // Check if product is in stock
      if (product.status === "out_of_stock") {
        showError("Product is out of stock");
        return;
      }

      // Add to cart
      await cartManager.addItem(currentCart.id, product.id, 1);

      // Update cart display
      currentCart = await cartManager.getById(currentCart.id);
      updateCartDisplay();

      // Show success feedback
      showSuccess(`${product.name} added to cart`);
    } catch (error) {
      console.error("Failed to add to cart:", error);
      showError(error.message || "Failed to add item to cart");
    }
  }

  // Update cart display
  function updateCartDisplay() {
    if (!currentCart) return;

    const cartItems = document.getElementById("cartItems");
    const cartCount = document.getElementById("cartCount");
    const subtotal = document.getElementById("subtotal");
    const tax = document.getElementById("tax");
    const total = document.getElementById("total");

    // Update cart count
    const itemCount = currentCart.items.reduce(
      (sum, item) => sum + item.quantity,
      0
    );
    cartCount.textContent = itemCount;

    // Update cart items
    if (currentCart.items.length === 0) {
      cartItems.innerHTML = `
                <div class="empty-cart">
                    <div class="empty-cart-icon">🛒</div>
                    <p>Your cart is empty</p>
                </div>
            `;
    } else {
      cartItems.innerHTML = currentCart.items
        .map(
          (item) => `
                <div class="cart-item" data-product-id="${item.productId}">
                    <div class="cart-item-info">
                        <div class="cart-item-name">${item.name}</div>
                        <div class="cart-item-price">₦${item.unitPrice.toFixed(
                          2
                        )}</div>
                    </div>
                    <div class="cart-item-quantity">
                        <button class="quantity-btn decrease" data-product-id="${
                          item.productId
                        }">-</button>
                        <span class="quantity">${item.quantity}</span>
                        <button class="quantity-btn increase" data-product-id="${
                          item.productId
                        }">+</button>
                    </div>
                    <div class="cart-item-total">₦${item.totalPrice.toFixed(
                      2
                    )}</div>
                    <button class="cart-item-remove" data-product-id="${
                      item.productId
                    }">×</button>
                </div>
            `
        )
        .join("");

      // Add event listeners to cart item buttons
      cartItems.querySelectorAll(".quantity-btn").forEach((btn) => {
        btn.addEventListener("click", handleQuantityChange);
      });

      cartItems.querySelectorAll(".cart-item-remove").forEach((btn) => {
        btn.addEventListener("click", handleRemoveItem);
      });
    }

    // Update totals
    subtotal.textContent = `₦${currentCart.subtotal.toFixed(2)}`;
    const taxAmount = currentCart.total - currentCart.subtotal;
    tax.textContent = `₦${taxAmount.toFixed(2)}`;
    total.textContent = `₦${currentCart.total.toFixed(2)}`;
  }

  // Handle quantity changes
  async function handleQuantityChange(e) {
    const productId = e.target.dataset.productId;
    const isIncrease = e.target.classList.contains("increase");

    try {
      const item = currentCart.items.find(
        (item) => item.productId === productId
      );
      if (!item) return;

      const newQuantity = isIncrease ? item.quantity + 1 : item.quantity - 1;

      if (newQuantity <= 0) {
        await cartManager.removeItem(currentCart.id, productId);
      } else {
        await cartManager.updateItemQuantity(
          currentCart.id,
          productId,
          newQuantity
        );
      }

      // Update cart
      currentCart = await cartManager.getById(currentCart.id);
      updateCartDisplay();
    } catch (error) {
      console.error("Failed to update quantity:", error);
      showError(error.message || "Failed to update quantity");
    }
  }

  // Handle item removal
  async function handleRemoveItem(e) {
    const productId = e.target.dataset.productId;

    try {
      await cartManager.removeItem(currentCart.id, productId);
      currentCart = await cartManager.getById(currentCart.id);
      updateCartDisplay();
    } catch (error) {
      console.error("Failed to remove item:", error);
      showError("Failed to remove item from cart");
    }
  }

  // Setup event listeners
  function setupEventListeners() {
    // Search functionality
    const searchInput = document.getElementById("searchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        renderProducts(e.target.value);
      });
    }

    // Clear cart button
    const clearCartBtn = document.getElementById("clearCart");
    if (clearCartBtn) {
      clearCartBtn.addEventListener("click", async () => {
        if (!currentCart || currentCart.items.length === 0) return;

        if (confirm("Are you sure you want to clear the cart?")) {
          try {
            await cartManager.clearCart(currentCart.id);
            currentCart = await cartManager.getById(currentCart.id);
            updateCartDisplay();
            showSuccess("Cart cleared");
          } catch (error) {
            console.error("Failed to clear cart:", error);
            showError("Failed to clear cart");
          }
        }
      });
    }

    // Checkout button
    const checkoutBtn = document.getElementById("checkout");
    if (checkoutBtn) {
      checkoutBtn.addEventListener("click", handleCheckout);
    }

    // Inventory page functionality
    setupInventoryPage();

    // Products page functionality
    setupProductsPage();

    // Sales page functionality
    setupSalesPage();
  }

  // Setup inventory page
  function setupInventoryPage() {
    const inventorySearch = document.querySelector(
      "#inventory-page .search-input"
    );
    const addInventoryBtn = document.querySelector(
      "#inventory-page .btn-primary"
    );

    if (inventorySearch) {
      inventorySearch.addEventListener("input", (e) => {
        renderInventoryTable(e.target.value);
      });
    }

    if (addInventoryBtn) {
      addInventoryBtn.addEventListener("click", () => {
        // Handle add inventory item
        alert("Add inventory item functionality would be implemented here");
      });
    }

    // Initial render
    renderInventoryTable();
    updateInventoryStats();
  }

  // Render inventory table
  function renderInventoryTable(searchTerm = "") {
    const tableBody = document.querySelector(
      "#inventory-page .inventory-table tbody"
    );
    if (!tableBody) return;

    let filteredProducts = products;

    if (searchTerm) {
      filteredProducts = products.filter((product) =>
        product.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    tableBody.innerHTML = filteredProducts
      .map(
        (product) => `
            <tr>
                <td>${product.name}</td>
                <td>${product.id}</td>
                <td>${product.quantity}</td>
                <td>₦${product.price.toFixed(2)}</td>
                <td><span class="status-badge ${product.status.replace(
                  "_",
                  "-"
                )}">${formatStatus(product.status)}</span></td>
                <td>
                    <button class="action-btn" onclick="editInventoryItem('${
                      product.id
                    }')">Edit</button>
                    <button class="action-btn danger" onclick="deleteInventoryItem('${
                      product.id
                    }')">Delete</button>
                </td>
            </tr>
        `
      )
      .join("");
  }

  // Update inventory statistics
  function updateInventoryStats() {
    const totalItemsEl = document.querySelector("#inventory-page .stat-value");
    const lowStockEl = document.querySelectorAll(
      "#inventory-page .stat-value"
    )[1];
    const inStockEl = document.querySelectorAll(
      "#inventory-page .stat-value"
    )[2];

    if (totalItemsEl) totalItemsEl.textContent = products.length;
    if (lowStockEl)
      lowStockEl.textContent = products.filter(
        (p) => p.status === "low_stock"
      ).length;
    if (inStockEl)
      inStockEl.textContent = products.filter(
        (p) => p.status === "in_stock"
      ).length;
  }

  // Setup products page
  function setupProductsPage() {
    const productsSearch = document.querySelector(
      "#products-page .search-input"
    );
    const addProductBtn = document.querySelector("#products-page .btn-primary");

    if (productsSearch) {
      productsSearch.addEventListener("input", (e) => {
        renderProductsGrid(e.target.value);
      });
    }

    if (addProductBtn) {
      addProductBtn.addEventListener("click", showCreateProductModal);
    }

    // Initial render
    renderProductsGrid();
  }

  // Render products grid for products page
  function renderProductsGrid(searchTerm = "") {
    const productsGrid = document.querySelector(
      "#products-page .products-edit-grid"
    );
    if (!productsGrid) return;

    let filteredProducts = products;

    if (searchTerm) {
      filteredProducts = products.filter((product) =>
        product.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    productsGrid.innerHTML = filteredProducts
      .map(
        (product) => `
            <div class="product-edit-card">
                <div class="product-edit-image">📦</div>
                <div class="product-edit-info">
                    <h3>${product.name}</h3>
                    <p class="product-edit-sku">SKU: ${product.id}</p>
                    <p class="product-edit-price">₦${product.price.toFixed(
                      2
                    )}</p>
                </div>
                <div class="product-edit-actions">
                    <button class="btn-icon" title="Edit" onclick="editProduct('${
                      product.id
                    }')">✏️</button>
                    <button class="btn-icon" title="Delete" onclick="deleteProduct('${
                      product.id
                    }')">🗑️</button>
                </div>
            </div>
        `
      )
      .join("");
  }

  // Global functions for button onclick handlers
  window.editInventoryItem = async function (productId) {
    try {
      const product = await productManager.getById(productId);
      if (product) {
        const newQuantity = prompt(
          `Update quantity for ${product.name}:`,
          product.quantity
        );
        if (newQuantity !== null && !isNaN(newQuantity)) {
          await productManager.updateQuantity(productId, parseInt(newQuantity));
          products = await productManager.getAll();
          renderInventoryTable();
          updateInventoryStats();
          renderProducts(); // Update POS page too
          showSuccess("Inventory updated successfully");
        }
      }
    } catch (error) {
      console.error("Failed to update inventory:", error);
      showError("Failed to update inventory");
    }
  };

  window.deleteInventoryItem = async function (productId) {
    if (confirm("Are you sure you want to delete this product?")) {
      try {
        await productManager.delete(productId);
        products = await productManager.getAll();
        renderInventoryTable();
        updateInventoryStats();
        renderProducts(); // Update POS page too
        showSuccess("Product deleted successfully");
      } catch (error) {
        console.error("Failed to delete product:", error);
        showError("Failed to delete product");
      }
    }
  };

  window.editProduct = async function (productId) {
    try {
      const product = await productManager.getById(productId);
      if (product) {
        // Simple edit dialog - in a real app, you'd use a modal
        const name = prompt("Product name:", product.name);
        const price = prompt("Product price:", product.price);
        const quantity = prompt("Product quantity:", product.quantity);

        if (name !== null && price !== null && quantity !== null) {
          await productManager.update(productId, {
            name: name,
            price: parseFloat(price),
            quantity: parseInt(quantity),
          });
          products = await productManager.getAll();
          renderProductsGrid();
          renderInventoryTable();
          updateInventoryStats();
          renderProducts(); // Update POS page too
          showSuccess("Product updated successfully");
        }
      }
    } catch (error) {
      console.error("Failed to update product:", error);
      showError("Failed to update product");
    }
  };

  window.deleteProduct = window.deleteInventoryItem; // Same function

  // Show create product modal
  function showCreateProductModal() {
    const modal = document.createElement("div");
    modal.className = "modal-overlay";
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <h2>Add New Product</h2>
          <button class="modal-close" onclick="closeModal()">&times;</button>
        </div>
        <div class="modal-body">
          <form id="createProductForm">
            <div class="form-group">
              <label for="productName">Product Name *</label>
              <input type="text" id="productName" name="name" required>
            </div>
            <div class="form-group">
              <label for="productPrice">Price *</label>
              <input type="number" id="productPrice" name="price" step="0.01" min="0" required>
            </div>
            <div class="form-group">
              <label for="productQuantity">Quantity</label>
              <input type="number" id="productQuantity" name="quantity" min="0" value="0">
            </div>
            <div class="form-group">
              <label for="productDescription">Description</label>
              <textarea id="productDescription" name="description" rows="3"></textarea>
            </div>
          </form>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
          <button type="button" class="btn btn-primary" onclick="createProduct()">Create Product</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Add event listener to close modal when clicking overlay
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        closeModal();
      }
    });
  }

  // Close modal
  window.closeModal = function () {
    const modal = document.querySelector(".modal-overlay");
    if (modal) {
      modal.remove();
    }
  };

  // Create product
  window.createProduct = async function () {
    const form = document.getElementById("createProductForm");
    const formData = new FormData(form);

    const productData = {
      name: formData.get("name"),
      price: parseFloat(formData.get("price")),
      quantity: parseInt(formData.get("quantity")) || 0,
      description: formData.get("description") || null,
    };

    try {
      // Validate required fields
      if (!productData.name || !productData.price) {
        showError("Product name and price are required");
        return;
      }

      if (productData.price < 0) {
        showError("Price cannot be negative");
        return;
      }

      if (productData.quantity < 0) {
        showError("Quantity cannot be negative");
        return;
      }

      // Create product
      const newProduct = await productManager.create(productData);

      // Refresh products list
      products = await productManager.getAll();

      // Update all product displays
      renderProducts();
      renderProductsGrid();
      renderInventoryTable();
      updateInventoryStats();

      // Close modal
      closeModal();

      // Show success message
      showSuccess(`Product "${newProduct.name}" created successfully`);
    } catch (error) {
      console.error("Failed to create product:", error);
      showError(error.message || "Failed to create product");
    }
  };

  // Handle checkout
  async function handleCheckout() {
    if (!currentCart || currentCart.items.length === 0) {
      showError("Cart is empty");
      return;
    }

    try {
      await new Promise((resolve) => {
        // Create modal if it doesn't exist
        let modal = document.getElementById("customerNameModal");
        if (!modal) {
          modal = document.createElement("div");
          modal.id = "customerNameModal";
          modal.style.position = "fixed";
          modal.style.left = "0";
          modal.style.top = "0";
          modal.style.width = "100vw";
          modal.style.height = "100vh";
          modal.style.background = "rgba(0,0,0,0.4)";
          modal.style.display = "flex";
          modal.style.alignItems = "center";
          modal.style.justifyContent = "center";
          modal.style.zIndex = "9999";
          modal.innerHTML = `
            <div style="background: #fff; border-radius: 8px; padding: 24px 20px; min-width: 320px; max-width: 90vw; box-shadow: 0 2px 18px rgba(0,0,0,0.2); display: flex; flex-direction: column; gap: 16px;">
              <h3 style="margin: 0 0 8px;">Customer Name (Optional)</h3>
              <input id="modalCustomerNameInput" type="text" placeholder="Enter customer name..." style="padding: 7px 11px; font-size: 1rem; border: 1px solid #bbb; border-radius: 4px; outline: none;">
              <div style="display: flex; justify-content: flex-end; gap: 8px;">
                <button id="modalCancelBtn" style="padding: 6px 16px; border: none; background: #ccc; color: #222; border-radius: 4px; cursor: pointer;">Cancel</button>
                <button id="modalOkBtn" style="padding: 6px 18px; border: none; background: #306de6; color: #fff; border-radius: 4px; cursor: pointer;">OK</button>
              </div>
            </div>
          `;
          document.body.appendChild(modal);
        }
        modal.style.display = "flex";

        // Autofocus input
        setTimeout(() => {
          const inp = document.getElementById("modalCustomerNameInput");
          if (inp) inp.focus();
        }, 10);

        // Button listeners
        function closeModal(name = "") {
          modal.style.display = "none";
          resolve(name);
        }

        const okBtn = modal.querySelector("#modalOkBtn");
        const cancelBtn = modal.querySelector("#modalCancelBtn");
        const input = modal.querySelector("#modalCustomerNameInput");

        function okHandler() {
          closeModal(input.value.trim());
        }
        function cancelHandler() {
          closeModal("");
        }
        function inputKeyHandler(e) {
          if (e.key === "Enter") okHandler();
          if (e.key === "Escape") cancelHandler();
        }

        okBtn.addEventListener("click", okHandler, { once: true });
        cancelBtn.addEventListener("click", cancelHandler, { once: true });
        input.addEventListener("keydown", inputKeyHandler, { once: false });

        modal.cleanup = () => {
          okBtn.removeEventListener("click", okHandler);
          cancelBtn.removeEventListener("click", cancelHandler);
          input.removeEventListener("keydown", inputKeyHandler);
        };

        // Clean up on resolve
        modal.addEventListener("transitionend", () => {
          if (modal.style.display === "none" && modal.cleanup) modal.cleanup();
        });
      }).then((name) => {
        window._customerNameCacheForCheckout = name;
      });
      const customerName = window._customerNameCacheForCheckout;
      delete window._customerNameCacheForCheckout;

      // Create sale from cart
      const sale = await salesManager.create(
        currentCart.id,
        customerName,
        "cash"
      );

      currentCart = await cartManager.create();
      localStorage.setItem("currentCartId", currentCart.id);

      // Update cart display
      updateCartDisplay();

      // Show success message with sale details
      alert(
        `Sale completed successfully!\n\nSale ID: ${
          sale.id
        }\nTotal: ₦${sale.total.toFixed(2)}\nCustomer: ${
          customerName || "Walk-in"
        }`
      );

      showSuccess("Checkout completed successfully");
    } catch (error) {
      console.error("Checkout failed:", error);
      showError(error.message || "Checkout failed");
    }
  }

  // Utility functions
  function showError(message) {
    // Simple error display - you could enhance this with a toast notification
    alert(`Error: ${message}`);
  }

  function showSuccess(message) {
    // Simple success display - you could enhance this with a toast notification
    console.log("Success:", message);
  }

  // Setup sales page
  function setupSalesPage() {
    const salesSearch = document.querySelector("#sales-page .search-input");
    const generateReportBtn = document.querySelector(
      "#sales-page .btn-primary"
    );

    if (salesSearch) {
      salesSearch.addEventListener("input", (e) => {
        renderSalesTable(e.target.value);
      });
    }

    if (generateReportBtn) {
      generateReportBtn.addEventListener("click", generateSalesReport);
    }

    // Initial render
    renderSalesTable();
  }

  // Render sales table
  async function renderSalesTable(searchTerm = "") {
    const tableBody = document.querySelector("#sales-page .sales-table tbody");
    if (!tableBody) return;

    try {
      let options = {};
      if (searchTerm) {
        options.customerName = searchTerm;
      }

      const sales = await salesManager.getAll(options);

      tableBody.innerHTML = sales
        .map(
          (sale) => `
            <tr>
                <td>${sale.id}</td>
                <td>${sale.customerName || "Walk-in"}</td>
                <td>₦${sale.total.toFixed(2)}</td>
                <td><span class="status-badge ${sale.status.replace(
                  "_",
                  "-"
                )}">${formatStatus(sale.status)}</span></td>
                <td>${new Date(sale.createdAt).toLocaleDateString()}</td>
                <td>
                    <button class="action-btn" onclick="viewSaleDetails('${
                      sale.id
                    }')">View</button>
                    <button class="action-btn" onclick="processSaleReturn('${
                      sale.id
                    }')">Return</button>
                </td>
            </tr>
          `
        )
        .join("");
    } catch (error) {
      console.error("Failed to render sales table:", error);
      showError("Failed to load sales data");
    }
  }

  // Generate sales report
  async function generateSalesReport() {
    try {
      const report = await salesManager.getSalesReport({});

      const reportContent = `
        <h3>Sales Report</h3>
        <p><strong>Total Sales:</strong> ₦${report.totalSales.toFixed(2)}</p>
        <p><strong>Total Transactions:</strong> ${report.totalTransactions}</p>
        <p><strong>Average Sale Amount:</strong> ₦${report.averageSaleAmount.toFixed(
          2
        )}</p>
        
        <h4>Top Products</h4>
        <table class="report-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Quantity Sold</th>
              <th>Revenue</th>
              <th>Times Sold</th>
            </tr>
          </thead>
          <tbody>
            ${report.productPerformance
              .slice(0, 10)
              .map(
                (product) => `
              <tr>
                <td>${product.productName}</td>
                <td>${product.totalQuantitySold}</td>
                <td>₦${product.totalRevenue.toFixed(2)}</td>
                <td>${product.timesSold}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      `;

      // Show report in modal
      showReportModal(reportContent);
    } catch (error) {
      console.error("Failed to generate sales report:", error);
      showError("Failed to generate sales report");
    }
  }

  // Show report modal
  function showReportModal(content) {
    const modal = document.createElement("div");
    modal.className = "modal-overlay";
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <h2>Sales Report</h2>
          <button class="modal-close" onclick="closeModal()">&times;</button>
        </div>
        <div class="modal-body">
          ${content}
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" onclick="closeModal()">Close</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Add event listener to close modal when clicking overlay
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        closeModal();
      }
    });
  }

  // Global functions for sales page
  window.viewSaleDetails = async function (saleId) {
    try {
      const sale = await salesManager.getById(saleId);
      if (sale) {
        const itemsHtml = sale.items
          .map(
            (item) => `
          <tr>
            <td>${item.name}</td>
            <td>${item.quantity}</td>
            <td>₦${item.unitPrice.toFixed(2)}</td>
            <td>₦${item.totalPrice.toFixed(2)}</td>
            <td>${item.returnedQuantity}</td>
          </tr>
        `
          )
          .join("");

        const content = `
          <h3>Sale Details</h3>
          <p><strong>Sale ID:</strong> ${sale.id}</p>
          <p><strong>Customer:</strong> ${sale.customerName || "Walk-in"}</p>
          <p><strong>Date:</strong> ${new Date(
            sale.createdAt
          ).toLocaleString()}</p>
          <p><strong>Subtotal:</strong> ₦${sale.subtotal.toFixed(2)}</p>
          <p><strong>Tax:</strong> ₦${sale.tax.toFixed(2)}</p>
          <p><strong>Total:</strong> ₦${sale.total.toFixed(2)}</p>
          <p><strong>Status:</strong> ${formatStatus(sale.status)}</p>
          
          <h4>Items</h4>
          <table class="report-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Quantity</th>
                <th>Unit Price</th>
                <th>Total</th>
                <th>Returned</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>
          
          ${
            sale.returns.length > 0
              ? `
            <h4>Returns</h4>
            ${sale.returns
              .map(
                (returnRecord) => `
              <div class="return-record">
                <p><strong>Return ID:</strong> ${returnRecord.id}</p>
                <p><strong>Type:</strong> ${returnRecord.returnType}</p>
                <p><strong>Refund Amount:</strong> ₦${returnRecord.refundAmount.toFixed(
                  2
                )}</p>
                <p><strong>Date:</strong> ${new Date(
                  returnRecord.createdAt
                ).toLocaleString()}</p>
                ${
                  returnRecord.reason
                    ? `<p><strong>Reason:</strong> ${returnRecord.reason}</p>`
                    : ""
                }
              </div>
            `
              )
              .join("")}
          `
              : ""
          }
        `;

        showReportModal(content);
      }
    } catch (error) {
      console.error("Failed to view sale details:", error);
      showError("Failed to load sale details");
    }
  };

  window.processSaleReturn = async function (saleId) {
    try {
      const sale = await salesManager.getById(saleId);
      if (!sale) {
        showError("Sale not found");
        return;
      }

      if (sale.status === "returned") {
        showError("This sale has already been fully returned");
        return;
      }

      // Show return modal
      showReturnModal(sale);
    } catch (error) {
      console.error("Failed to process return:", error);
      showError("Failed to process return");
    }
  };

  // Show return modal
  function showReturnModal(sale) {
    const modal = document.createElement("div");
    modal.className = "modal-overlay";
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <h2>Process Return/Exchange</h2>
          <button class="modal-close" onclick="closeModal()">&times;</button>
        </div>
        <div class="modal-body">
          <p><strong>Sale ID:</strong> ${sale.id}</p>
          <p><strong>Customer:</strong> ${sale.customerName || "Walk-in"}</p>
          
          <h4>Select Items to Return</h4>
          <div class="return-items">
            ${sale.items
              .filter((item) => item.remainingQuantity > 0)
              .map(
                (item) => `
              <div class="return-item">
                <label>
                  <input type="checkbox" class="item-checkbox" data-sale-item-id="${item.id}" data-max-quantity="${item.remainingQuantity}">
                  ${item.name} (Available: ${item.remainingQuantity})
                </label>
                <input type="number" class="return-quantity" data-sale-item-id="${item.id}" min="1" max="${item.remainingQuantity}" value="1" disabled>
              </div>
            `
              )
              .join("")}
          </div>
          
          <div class="form-group">
            <label for="returnType">Return Type</label>
            <select id="returnType" name="returnType">
              <option value="return">Return Items</option>
              <option value="exchange">Exchange Items</option>
              <option value="cash_refund">Cash Refund</option>
            </select>
          </div>
          
          <div class="form-group">
            <label for="returnReason">Reason (optional)</label>
            <textarea id="returnReason" name="returnReason" rows="3"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
          <button type="button" class="btn btn-primary" onclick="processReturn('${
            sale.id
          }')">Process Return</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Add event listeners
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        closeModal();
      }
    });

    // Handle checkbox changes
    modal.querySelectorAll(".item-checkbox").forEach((checkbox) => {
      checkbox.addEventListener("change", (e) => {
        const quantityInput = modal.querySelector(
          `.return-quantity[data-sale-item-id="${e.target.dataset.saleItemId}"]`
        );
        quantityInput.disabled = !e.target.checked;
      });
    });

    // Handle return type change
    modal.querySelector("#returnType").addEventListener("change", (e) => {
      // Could show/hide exchange items section here
    });
  }

  // Process return
  window.processReturn = async function (saleId) {
    try {
      const modal = document.querySelector(".modal-overlay");
      const returnType = modal.querySelector("#returnType").value;
      const reason = modal.querySelector("#returnReason").value;

      // Get selected items
      const returnItems = [];
      modal.querySelectorAll(".item-checkbox:checked").forEach((checkbox) => {
        const quantity = parseInt(
          modal.querySelector(
            `.return-quantity[data-sale-item-id="${checkbox.dataset.saleItemId}"]`
          ).value
        );
        returnItems.push({
          saleItemId: parseInt(checkbox.dataset.saleItemId),
          quantity: quantity,
        });
      });

      if (returnItems.length === 0) {
        showError("Please select at least one item to return");
        return;
      }

      // Process return
      const returnRecord = await salesManager.processReturn(
        saleId,
        returnItems,
        returnType,
        [],
        reason
      );

      // Refresh sales table
      renderSalesTable();

      // Close modal
      closeModal();

      // Show success message
      showSuccess(
        `Return processed successfully! Refund amount: ₦${returnRecord.refundAmount.toFixed(
          2
        )}`
      );
    } catch (error) {
      console.error("Failed to process return:", error);
      showError(error.message || "Failed to process return");
    }
  };

  // Utility function to format status
  function formatStatus(status) {
    return status
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }
});
