// Sidebar toggle functionality
document.addEventListener('DOMContentLoaded', function() {
    const hamburgerBtns = document.querySelectorAll('.hamburger-btn');
    const sidebar = document.querySelector('.sidebar');
    const sidebarOverlay = document.getElementById('sidebarOverlay');
    const navItems = document.querySelectorAll('.nav-item');
    const pages = document.querySelectorAll('.page-content');
    
    // Function to toggle sidebar
    function toggleSidebar() {
        sidebar.classList.toggle('closed');
        if (sidebarOverlay) {
            if (sidebar.classList.contains('closed')) {
                sidebarOverlay.classList.remove('active');
            } else {
                sidebarOverlay.classList.add('active');
            }
        }
    }
    
    // Toggle sidebar for all hamburger buttons
    hamburgerBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            toggleSidebar();
        });
    });
    
    // Close sidebar when clicking overlay
    if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', function() {
            if (!sidebar.classList.contains('closed')) {
                toggleSidebar();
            }
        });
    }
    
    // Close sidebar when clicking nav items on mobile
    navItems.forEach(item => {
        item.addEventListener('click', function() {
            if (window.innerWidth <= 768 && !sidebar.classList.contains('closed')) {
                toggleSidebar();
            }
        });
    });
    
    // Initialize sidebar state based on screen size
    function initSidebarState() {
        if (window.innerWidth <= 768) {
            sidebar.classList.add('closed');
        } else {
            sidebar.classList.remove('closed');
        }
    }
    
    // Initialize on load
    initSidebarState();
    
    // Handle window resize
    let resizeTimer;
    window.addEventListener('resize', function() {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function() {
            if (window.innerWidth > 768) {
                sidebar.classList.remove('closed');
                if (sidebarOverlay) {
                    sidebarOverlay.classList.remove('active');
                }
            } else {
                if (!sidebar.classList.contains('closed')) {
                    sidebar.classList.add('closed');
                }
            }
        }, 250);
    });
    
    // Page navigation
    navItems.forEach(item => {
        item.addEventListener('click', function(e) {
            e.preventDefault();
            
            // Remove active class from all nav items
            navItems.forEach(nav => nav.classList.remove('active'));
            
            // Add active class to clicked item
            this.classList.add('active');
            
            // Hide all pages
            pages.forEach(page => page.classList.remove('active'));
            
            // Show selected page
            const pageId = this.getAttribute('data-page');
            const targetPage = document.getElementById(pageId + '-page');
            if (targetPage) {
                targetPage.classList.add('active');
            }
        });
    });
});
