import React from 'react';
import { Link } from 'react-router-dom';

function Sidebar({ isOpen, onToggleSidebar, userRole, theme, toggleTheme }) {
  const handleLinkClick = () => {
    if (isOpen) {
      onToggleSidebar(); // Close sidebar on navigation
    }
  };

  return (
    <div
      className={`offcanvas offcanvas-start ${isOpen ? 'show' : ''}`}
      tabIndex="-1"
      id="sidebar"
      aria-labelledby="sidebarLabel"
      style={{ visibility: isOpen ? 'visible' : 'hidden' }} // Control visibility for CSS transitions
    >
      <div className="offcanvas-header border-bottom">
        <h5 className="offcanvas-title" id="sidebarLabel">
          <i className="bi bi-phone-flip me-2"></i>RenewMobile
        </h5>
        <button
          type="button"
          className="btn-close text-reset"
          onClick={onToggleSidebar}
          aria-label="Close"
        ></button>
      </div>
      <div className="offcanvas-body d-flex flex-column p-0">
        <ul className="nav flex-column p-3">
          {userRole === 'admin' && (
            <li className="nav-item">
              <Link className="nav-link text-danger fw-bold" to="/app/admin-dashboard" onClick={handleLinkClick}>
                <i className="bi bi-shield-lock-fill me-2"></i>Admin Dashboard
              </Link>
            </li>
          )}
          <li className="nav-item">
            <Link className="nav-link" to="/app/dashboard" onClick={handleLinkClick}>
              <i className="bi bi-grid-1x2-fill me-2"></i>Dashboard
            </Link>
          </li>
          <li className="nav-item">
            <Link className="nav-link" to="/app/chat" onClick={handleLinkClick}>
              <i className="bi bi-chat-dots-fill me-2"></i>Chat
            </Link>
          </li>
          <li className="nav-item">
            <Link className="nav-link" to="/app/profile" onClick={handleLinkClick}>
              <i className="bi bi-person-badge-fill me-2"></i>Profile & Settings
            </Link>
          </li>

          {/* Consumer Specific Links */}
          {userRole === 'customer' && (
            <>
              <li className="nav-item mt-3 mb-1 px-2"><small className="text-muted text-uppercase fw-bold">Device Selling</small></li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/create-listing" onClick={handleLinkClick}>
                  List New Device
                </Link>
              </li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/my-listings" onClick={handleLinkClick}>
                  My Device Listings
                </Link>
              </li>
              <li className="nav-item mt-3 mb-1 px-2"><small className="text-muted text-uppercase fw-bold">Merchant Services</small></li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/browse-merchants" onClick={handleLinkClick}>
                  Browse Merchants
                </Link>
              </li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/browse-b2c-listings" onClick={handleLinkClick}>
                  Browse Refurbished Devices
                </Link>
              </li>
              <li className="nav-item mt-3 mb-1 px-2"><small className="text-muted text-uppercase fw-bold">My Activity</small></li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/customer-orders" onClick={handleLinkClick}>
                  My Orders & Requests
                </Link>
              </li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/my-watchlist" onClick={handleLinkClick}>
                  My Watchlist
                </Link>
              </li>
            </>
          )}

          {/* Recycler Specific Links */}
          {userRole === 'recycler' && (
            <>
              <li className="nav-item mt-3 mb-1 px-2"><small className="text-muted text-uppercase fw-bold">E-Waste Market</small></li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/recycler/disposal-requests" onClick={handleLinkClick}>
                  Browse Disposal Requests
                </Link>
              </li>
            </>
          )}

          {/* Merchant Specific Links */}
          {userRole === 'merchant' && (
            <>
              <li className="nav-item mt-3 mb-1 px-2"><small className="text-muted text-uppercase fw-bold">Device Sourcing</small></li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/browse-c2b-listings" onClick={handleLinkClick}>
                  Browse Consumer Listings
                </Link>
              </li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/my-offers" onClick={handleLinkClick}>
                  My Offers & Requests
                </Link>
              </li>
              <li className="nav-item mt-3 mb-1 px-2"><small className="text-muted text-uppercase fw-bold">Inventory Management</small></li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/inventory" onClick={handleLinkClick}>
                  My Inventory
                </Link>
              </li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/inventory/add" onClick={handleLinkClick}>
                  Add Item
                </Link>
              </li>
              <li className="nav-item mt-3 mb-1 px-2"><small className="text-muted text-uppercase fw-bold">Business</small></li>
              <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/sales" onClick={handleLinkClick}>
                  Sales Dashboard
                </Link>
              </li>
               <li className="nav-item mt-3 mb-1 px-2"><small className="text-muted text-uppercase fw-bold">E-Waste Disposal</small></li>
               <li className="nav-item">
                <Link className="nav-link ps-4" to="/app/disposal-requests" onClick={handleLinkClick}>
                  My Disposal Requests
                </Link>
              </li>
            </>
          )}
        </ul>
        
        <ul className="nav flex-column mt-auto p-3">
            <li className="nav-item border-top pt-3">
                <button
                className="nav-link btn btn-link text-start w-100"
                onClick={toggleTheme}
                >
                <i className={`bi ${theme === 'light' ? 'bi-moon-stars-fill' : 'bi-sun-fill'} me-2`}></i>
                {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
                </button>
            </li>
        </ul>
      </div>
    </div>
  );
}

export default Sidebar;