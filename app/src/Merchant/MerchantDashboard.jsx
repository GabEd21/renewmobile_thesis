import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs, limit, orderBy, getCountFromServer } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function MerchantDashboard({ currentUser }) {
    const [stats, setStats] = useState({ inventoryCount: 0, pendingOffers: 0, salesCount: 0 });
    const [actionItems, setActionItems] = useState({ newDeviceListings: [], newServiceRequests: [] });
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        const fetchData = async () => {
            if (!currentUser?.uid) return;
            setLoading(true);

            try {
                // Fetch stats
                const inventoryQuery = query(collection(db, 'inventory'), where('merchantId', '==', currentUser.uid), where('status', '==', 'in_stock'));
                const inventorySnapshot = await getCountFromServer(inventoryQuery);
                const inventoryCount = inventorySnapshot.data().count;

                const offersQuery = query(collection(db, 'serviceRequests'), where('merchantId', '==', currentUser.uid), where('status', '==', 'pending_merchant_review'));
                const offersSnapshot = await getCountFromServer(offersQuery);
                const pendingOffers = offersSnapshot.data().count;

                const salesQuery = query(collection(db, 'serviceRequests'), where('merchantId', '==', currentUser.uid), where('status', '==', 'completed'));
                const salesSnapshot = await getCountFromServer(salesQuery);
                const salesCount = salesSnapshot.data().count;
                
                setStats({ inventoryCount, pendingOffers, salesCount });

                // Fetch action items
                const newDeviceListingsQuery = query(
                    collection(db, 'deviceListings'),
                    where('status', '==', 'available'),
                    orderBy('createdAt', 'desc'),
                    limit(5)
                );
                const listingsSnapshot = await getDocs(newDeviceListingsQuery);
                const newDeviceListings = listingsSnapshot.docs
                    .map(doc => ({ id: doc.id, ...doc.data() }))
                    .filter(listing => listing.sellerId !== currentUser.uid);

                const newServiceRequestsQuery = query(
                    collection(db, 'serviceRequests'),
                    where('merchantId', '==', currentUser.uid),
                    where('status', '==', 'pending_merchant_review'),
                    orderBy('createdAt', 'desc'),
                    limit(5)
                );
                const requestsSnapshot = await getDocs(newServiceRequestsQuery);
                const newServiceRequests = requestsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                
                setActionItems({ newDeviceListings, newServiceRequests });

            } catch (error) {
                console.error("Error fetching merchant dashboard data:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [currentUser]);

    const getStatusBadge = (status) => {
        let badgeClass = 'secondary';
        if (status === 'pending_merchant_review') badgeClass = 'warning';
        return <span className={`badge bg-${badgeClass}`}>{status?.replace(/_/g, ' ')}</span>;
    };

    const getConditionBadge = (condition) => {
        switch (condition) {
          case 'new': return <span className="badge bg-success">New</span>;
          case 'used_like_new': return <span className="badge bg-primary">Like New</span>;
          case 'used_good': return <span className="badge bg-info text-dark">Good</span>;
          case 'used_fair': return <span className="badge bg-warning text-dark">Fair</span>;
          case 'for_parts': return <span className="badge bg-danger">For Parts</span>;
          default: return <span className="badge bg-secondary">{condition?.replace(/_/g, ' ')}</span>;
        }
    };


    if (loading) {
        return <div className="text-center p-5"><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
    }

    return (
        <div>
            <div className="d-flex justify-content-between flex-wrap flex-md-nowrap align-items-center pt-3 pb-2 mb-3 border-bottom">
                <h1 className="h2">Merchant Dashboard</h1>
                <div className="btn-toolbar mb-2 mb-md-0">
                    <Link to="/app/browse-c2b-listings" className="btn btn-sm btn-outline-primary me-2">
                        <i className="bi bi-search me-1"></i>
                        Browse C2B Listings
                    </Link>
                    <Link to="/app/inventory/add" className="btn btn-sm btn-success">
                        <i className="bi bi-plus-lg me-1"></i>
                        Add to Inventory
                    </Link>
                </div>
            </div>

            {/* Quick Stats */}
            <div className="row g-4 mb-4">
                <div className="col-md-4">
                    <div className="card text-center h-100">
                        <div className="card-body d-flex flex-column">
                            <i className="bi bi-box-seam-fill text-primary" style={{fontSize: '3rem'}}></i>
                            <h5 className="card-title mt-2">In-Stock Inventory</h5>
                            <p className="card-text fs-1 fw-bold">{stats.inventoryCount}</p>
                            <div className="mt-auto">
                                <Link to="/app/inventory" className="btn btn-primary me-2">Manage Inventory</Link>
                                <Link to="/app/inventory-aging-report" className="btn btn-outline-secondary">Aging Report</Link>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-md-4">
                    <div className="card text-center h-100">
                        <div className="card-body d-flex flex-column">
                            <i className="bi bi-inbox-fill text-warning" style={{fontSize: '3rem'}}></i>
                            <h5 className="card-title mt-2">Pending Reviews</h5>
                            <p className="card-text fs-1 fw-bold">{stats.pendingOffers}</p>
                            <div className="mt-auto">
                                <Link to="/app/my-offers" className="btn btn-primary">View Requests</Link>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-md-4">
                    <div className="card text-center h-100">
                        <div className="card-body d-flex flex-column">
                            <i className="bi bi-check-circle-fill text-success" style={{fontSize: '3rem'}}></i>
                            <h5 className="card-title mt-2">Total Completed Sales</h5>
                            <p className="card-text fs-1 fw-bold">{stats.salesCount}</p>
                            <div className="mt-auto">
                                <Link to="/app/sales" className="btn btn-primary">View Sales Data</Link>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Action Items */}
            <div className="row g-4">
                <div className="col-lg-6">
                    <div className="card h-100">
                        <div className="card-header">
                            <h4 className="mb-0"><i className="bi bi-phone-flip me-2"></i>New Consumer Device Listings</h4>
                        </div>
                        <div className="card-body p-0">
                            {actionItems.newDeviceListings.length > 0 ? (
                                <div className="list-group list-group-flush">
                                    {actionItems.newDeviceListings.map(listing => (
                                        <div key={listing.id} className="list-group-item d-flex justify-content-between align-items-center">
                                            <div>
                                                <strong>{listing.brand} {listing.model}</strong>
                                                <div className="d-flex align-items-center gap-2">
                                                  {getConditionBadge(listing.condition)}
                                                  <small className="text-muted">from {listing.sellerName}</small>
                                                </div>
                                            </div>
                                            <span className="text-primary fw-bold">PHP {listing.askingPrice?.toLocaleString()}</span>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="d-flex flex-column justify-content-center align-items-center h-100 text-center p-4">
                                  <i className="bi bi-moon-stars fs-1 text-muted"></i>
                                  <p className="mt-3 mb-0 text-muted">All quiet on the listings front.</p>
                                  <small className="text-muted">No new consumer listings right now.</small>
                                </div>
                            )}
                        </div>
                         <div className="card-footer text-center bg-body-tertiary">
                            <Link to="/app/browse-c2b-listings">View All Consumer Listings</Link>
                        </div>
                    </div>
                </div>
                <div className="col-lg-6">
                    <div className="card h-100">
                        <div className="card-header">
                            <h4 className="mb-0"><i className="bi bi-tools me-2"></i>Incoming Service Requests</h4>
                        </div>
                        <div className="card-body p-0">
                            {actionItems.newServiceRequests.length > 0 ? (
                                <div className="list-group list-group-flush">
                                    {actionItems.newServiceRequests.map(req => (
                                        <Link to={`/app/service-request-details/${req.id}`} key={req.id} className="list-group-item list-group-item-action d-flex justify-content-between align-items-center">
                                            <div>
                                                <strong>{req.requestType.replace(/_/g, ' ')}</strong>
                                                <small className="d-block text-muted">From: {req.customerName}</small>
                                            </div>
                                            {getStatusBadge(req.status)}
                                        </Link>
                                    ))}
                                </div>
                            ) : (
                                <div className="d-flex flex-column justify-content-center align-items-center h-100 text-center p-4">
                                    <i className="bi bi-person-check fs-1 text-muted"></i>
                                    <p className="mt-3 mb-0 text-muted">You're all caught up!</p>
                                    <small className="text-muted">No new service requests requiring your attention.</small>
                                </div>
                            )}
                        </div>
                         <div className="card-footer text-center bg-body-tertiary">
                            <Link to="/app/my-offers">View All My Offers & Requests</Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default MerchantDashboard;