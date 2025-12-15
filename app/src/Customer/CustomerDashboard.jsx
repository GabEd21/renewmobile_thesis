import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs, limit, orderBy, getCountFromServer } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function CustomerDashboard({ currentUser }) {
  const [stats, setStats] = useState({ activeRequests: 0, activeListings: 0, watchlistItems: 0 });
  const [summaryData, setSummaryData] = useState({
    recentRequests: [],
    recentListings: [],
  });
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchSummaryData = async () => {
      if (!currentUser?.uid) return;
      setLoading(true);
      try {
        // These statuses are considered 'history' and not active
        const historyStatuses = ['completed', 'rejected_by_merchant', 'customer_rejected_merchant_offer', 'merchant_rejected_counter_offer', 'cancelled'];

        // Fetch stats
        const activeRequestsQuery = query(
          collection(db, 'serviceRequests'),
          where('customerId', '==', currentUser.uid),
          where('status', 'not-in', historyStatuses)
        );
        const activeRequestsSnapshot = await getCountFromServer(activeRequestsQuery);

        const activeListingsQuery = query(
          collection(db, 'deviceListings'),
          where('sellerId', '==', currentUser.uid),
          where('status', '==', 'available')
        );
        const activeListingsSnapshot = await getCountFromServer(activeListingsQuery);

        const watchlistCount = currentUser.watchlist?.length || 0;

        setStats({
            activeRequests: activeRequestsSnapshot.data().count,
            activeListings: activeListingsSnapshot.data().count,
            watchlistItems: watchlistCount
        });

        // Fetch recent items for display lists (limit 5)
        const requestsQuery = query(
          collection(db, 'serviceRequests'),
          where('customerId', '==', currentUser.uid),
          orderBy('updatedAt', 'desc'),
          limit(5)
        );
        const requestsSnapshot = await getDocs(requestsQuery);
        const recentRequests = requestsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        const listingsQuery = query(
          collection(db, 'deviceListings'),
          where('sellerId', '==', currentUser.uid),
          orderBy('createdAt', 'desc'),
          limit(5)
        );
        const listingsSnapshot = await getDocs(listingsQuery);
        const recentListings = listingsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        setSummaryData({ recentRequests, recentListings });
      } catch (error) {
        console.error("Error fetching dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchSummaryData();
  }, [currentUser]);

  const renderStatusBadge = (status) => {
    let badgeClass = 'secondary';
    if (status?.includes('pending') || status?.includes('review')) badgeClass = 'warning';
    else if (status?.includes('accepted') || status?.includes('verified') || status?.includes('shipped') || status === 'on_hold') badgeClass = 'primary';
    else if (status?.includes('completed') || status === 'sold' || status === 'available') badgeClass = 'success';
    else if (status?.includes('rejected') || status?.includes('cancelled')) badgeClass = 'danger';
    return <span className={`badge bg-${badgeClass} text-capitalize`}>{status?.replace(/_/g, ' ')}</span>;
  };

  if (loading) {
    return <div className="text-center p-5"><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
  }

  return (
    <div>
        <div className="d-flex justify-content-between flex-wrap flex-md-nowrap align-items-center pt-3 pb-2 mb-3 border-bottom">
            <h1 className="h2">Welcome, {currentUser.name}!</h1>
            <div className="btn-toolbar mb-2 mb-md-0">
                <Link to="/app/browse-b2c-listings" className="btn btn-sm btn-outline-primary me-2">
                    <i className="bi bi-bag-check-fill me-1"></i>
                    Buy Refurbished
                </Link>
                <Link to="/app/create-listing" className="btn btn-sm btn-success">
                    <i className="bi bi-plus-lg me-1"></i>
                    Sell a Device
                </Link>
            </div>
        </div>

        {/* Quick Stats */}
        <div className="row g-4 mb-4">
            <div className="col-md-4">
                <div className="card text-center h-100">
                    <div className="card-body d-flex flex-column">
                        <i className="bi bi-inbox-fill text-primary" style={{fontSize: '3rem'}}></i>
                        <h5 className="card-title mt-2">Active Orders & Requests</h5>
                        <p className="card-text fs-1 fw-bold">{stats.activeRequests}</p>
                        <div className="mt-auto">
                            <Link to="/app/customer-orders" className="btn btn-primary">Manage Requests</Link>
                        </div>
                    </div>
                </div>
            </div>
            <div className="col-md-4">
                <div className="card text-center h-100">
                    <div className="card-body d-flex flex-column">
                        <i className="bi bi-card-checklist text-warning" style={{fontSize: '3rem'}}></i>
                        <h5 className="card-title mt-2">My Active Listings</h5>
                        <p className="card-text fs-1 fw-bold">{stats.activeListings}</p>
                        <div className="mt-auto">
                            <Link to="/app/my-listings" className="btn btn-primary">Manage Listings</Link>
                        </div>
                    </div>
                </div>
            </div>
            <div className="col-md-4">
                <div className="card text-center h-100">
                    <div className="card-body d-flex flex-column">
                        <i className="bi bi-bookmark-star-fill text-success" style={{fontSize: '3rem'}}></i>
                        <h5 className="card-title mt-2">My Watchlist</h5>
                        <p className="card-text fs-1 fw-bold">{stats.watchlistItems}</p>
                        <div className="mt-auto">
                            <Link to="/app/my-watchlist" className="btn btn-primary">View Watchlist</Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        {/* Action Items */}
        <div className="row g-4">
          <div className="col-lg-6">
            <div className="card h-100">
              <div className="card-header d-flex justify-content-between align-items-center">
                <h4 className="mb-0"><i className="bi bi-clock-history me-2"></i>Recent Activity</h4>
                <Link to="/app/customer-orders" className="btn btn-sm btn-outline-secondary">View All <i className="bi bi-arrow-right-short"></i></Link>
              </div>
              <div className="list-group list-group-flush">
                {summaryData.recentRequests.length > 0 ? (
                    summaryData.recentRequests.map(req => (
                      <a href="#" onClick={(e) => { e.preventDefault(); navigate(`/app/service-request-details/${req.id}`)}} key={req.id} className="list-group-item list-group-item-action d-flex justify-content-between align-items-center">
                        <div>
                          <strong className="text-capitalize">{req.requestType.replace(/_/g, ' ')}</strong>
                          <small className="d-block text-muted">
                            {req.deviceBrand} {req.deviceModel} &middot; {req.updatedAt?.toDate().toLocaleDateString()}
                          </small>
                        </div>
                        {renderStatusBadge(req.status)}
                      </a>
                    ))
                ) : (
                  <div className="d-flex flex-column justify-content-center align-items-center h-100 text-center p-4">
                    <i className="bi bi-moon-stars fs-1 text-muted"></i>
                    <p className="mt-3 mb-0 text-muted">No recent activity to show.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="col-lg-6">
            <div className="card h-100">
              <div className="card-header d-flex justify-content-between align-items-center">
                <h4 className="mb-0"><i className="bi bi-phone-flip me-2"></i>My Recent Listings</h4>
                <Link to="/app/my-listings" className="btn btn-sm btn-outline-secondary">View All <i className="bi bi-arrow-right-short"></i></Link>
              </div>
              <div className="list-group list-group-flush">
                {summaryData.recentListings.length > 0 ? (
                    summaryData.recentListings.map(listing => (
                      <a href="#" onClick={(e) => { e.preventDefault(); navigate(`/app/view-listing-offers/${listing.id}`)}} key={listing.id} className="list-group-item list-group-item-action d-flex justify-content-between align-items-center">
                        <div>
                         <strong>{listing.brand} {listing.model}</strong>
                          <small className="d-block text-muted">
                            Listed on: {listing.createdAt?.toDate().toLocaleDateString()}
                          </small>
                        </div>
                        {renderStatusBadge(listing.status)}
                      </a>
                    ))
                ) : (
                  <div className="d-flex flex-column justify-content-center align-items-center h-100 text-center p-4">
                    <i className="bi bi-journal-plus fs-1 text-muted"></i>
                    <p className="mt-3 mb-0 text-muted">You haven't listed any devices yet.</p>
                    <Link to="/app/create-listing" className="btn btn-sm btn-primary mt-2">Create a Listing</Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
    </div>
  );
}

export default CustomerDashboard;