import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';

function Layout({
  user,
  onLogout,
  appLoading,
  theme,
  toggleTheme
}) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const location = useLocation();

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);

  // Determine header title based on the current route
  const getHeaderTitle = (pathname) => {
    const path = pathname.replace('/app/', '');
    if (path.startsWith('dashboard')) {
        if (user.role === 'customer') return 'Customer Portal';
        if (user.role === 'merchant') return 'Merchant Portal';
        if (user.role === 'recycler') return 'Recycler Portal';
        if (user.role === 'admin') return 'Admin Portal';
    }
    if (path.startsWith('admin-dashboard')) return 'Admin Dashboard';
    if (path.startsWith('profile')) return 'Profile & Settings';
    if (path.startsWith('chat')) return 'Chat System';
    if (path.startsWith('create-listing')) return 'List New Device';
    if (path.startsWith('my-listings')) return 'My Device Listings';
    if (path.startsWith('view-listing-offers')) return 'View Listing Offers';
    if (path.startsWith('browse-c2b-listings')) return 'Browse Consumer Listings';
    if (path.startsWith('browse-b2c-listings')) return 'Refurbished Devices';
    if (path.startsWith('b2c-listing-details')) return 'Device Details';
    if (path.startsWith('my-watchlist')) return 'My Watchlist';
    if (path.startsWith('my-offers')) return 'My Offers & Requests';
    if (path.startsWith('inventory/add')) return 'Add Inventory Item';
    if (path.startsWith('inventory-aging-report')) return 'Inventory Aging Report';
    if (path.startsWith('inventory')) return 'My Inventory';
    if (path.startsWith('merchant-offer-details')) return 'Offer Transaction Details';
    if (path.startsWith('browse-merchants')) return 'Browse Merchants';
    if (path.startsWith('view-merchant-profile')) return 'Merchant Profile';
    if (path.startsWith('service-request-fix-phone')) return 'Fix Phone Request';
    if (path.startsWith('service-request-sell-broken-phone')) return 'Sell Broken Phone Request';
    if (path.startsWith('customer-orders')) return 'My Orders & Requests';
    if (path.startsWith('service-request-details')) return 'Service Request Details';
    if (path.startsWith('part-details')) return 'Part Details';
    if (path.startsWith('sales')) return 'Sales Dashboard';
    if (path.startsWith('disposal/create')) return 'Create Disposal Lot';
    if (path.startsWith('disposal/select-recyclers')) return 'Select Recyclers for Bid';
    if (path.startsWith('disposal-requests')) return 'My Disposal Requests';
    if (path.startsWith('disposal-request')) return 'Disposal Lot Details';
    if (path.startsWith('recycler/disposal-requests')) return 'Browse Disposal Lots';
    if (path.startsWith('recycler/disposal-request')) return 'Lot Details & Bidding';
    if (path.startsWith('dispute')) return 'Dispute Resolution Center';
    return 'RenewMobile'; // Default title
  };

  const currentHeaderTitle = getHeaderTitle(location.pathname);

  return (
    <div>
      <Header
        title={currentHeaderTitle}
        onToggleSidebar={toggleSidebar}
        onLogout={onLogout}
        appLoading={appLoading}
        theme={theme}
        toggleTheme={toggleTheme}
        currentUser={user}
      />
      <Sidebar
        isOpen={isSidebarOpen}
        onToggleSidebar={toggleSidebar}
        userRole={user.role}
        theme={theme}
        toggleTheme={toggleTheme}
      />
      <main className="container-fluid mt-3" style={{ paddingTop: '56px' }}>
        {/* The Outlet component will render the matched child route component from App.jsx */}
        <Outlet />
      </main>
      {isSidebarOpen && <div className="offcanvas-backdrop fade show" onClick={toggleSidebar}></div>}
    </div>
  );
}

export default Layout;