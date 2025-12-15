import React from 'react';
import NotificationBell from './NotificationBell';

function Header({ title, onToggleSidebar, onLogout, appLoading, currentUser }) {
  // bg-body-tertiary will adapt to the data-bs-theme attribute on <html>
  // The navbar-expand-lg class is for responsiveness.
  // Bootstrap's data-bs-theme attribute should handle text color inversion automatically.
  return (
    <nav className={`navbar navbar-expand-lg bg-body-tertiary sticky-top shadow-sm`}>
      <div className="container-fluid">
        <button
          className="btn btn-outline-secondary me-2"
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
        >
          <i className="bi bi-list"></i>
        </button>
        <span className="navbar-brand mb-0 h1">{title}</span>
        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#headerNav"
          aria-controls="headerNav"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon"></span>
        </button>
        <div className="collapse navbar-collapse" id="headerNav">
          <ul className="navbar-nav ms-auto mb-2 mb-lg-0 align-items-center">
            {currentUser && (
              <li className="nav-item me-3">
                <NotificationBell currentUser={currentUser} />
              </li>
            )}
            <li className="nav-item">
              <button className="btn btn-danger" onClick={onLogout} disabled={appLoading}>
                <i className="bi bi-box-arrow-right me-2"></i>
                Logout
              </button>
            </li>
          </ul>
        </div>
      </div>
    </nav>
  );
}

export default Header;