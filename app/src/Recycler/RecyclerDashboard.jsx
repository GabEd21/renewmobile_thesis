import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function RecyclerDashboard({ currentUser }) {
    const navigate = useNavigate();
    const [activeLots, setActiveLots] = useState([]);
    const [completedLots, setCompletedLots] = useState([]);
    const [availableBids, setAvailableBids] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!currentUser?.uid) return;

        // Query for lots the recycler has won and are in-progress
        const activeLotsQuery = query(
            collection(db, "disposalLots"),
            where("winningRecyclerId", "==", currentUser.uid),
            where("status", "not-in", ["completed", "draft"])
        );
        
        const unsubscribeActive = onSnapshot(activeLotsQuery, (snapshot) => {
            setActiveLots(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        }, (err) => {
            console.error("Error fetching active lots:", err);
            setError(prev => prev + "\nFailed to load active lots.");
        });

        // Query for completed lots
        const completedLotsQuery = query(
            collection(db, "disposalLots"),
            where("winningRecyclerId", "==", currentUser.uid),
            where("status", "==", "completed")
        );

        const unsubscribeCompleted = onSnapshot(completedLotsQuery, (snapshot) => {
            setCompletedLots(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        }, (err) => {
            console.error("Error fetching completed lots:", err);
            setError(prev => prev + "\nFailed to load completed lots.");
        });

        // Query for lots available for bidding
        const availableBidsQuery = query(
            collection(db, "disposalLots"),
            where("status", "==", "awaiting_bids"),
            where("solicitedRecyclers", "array-contains", currentUser.uid)
        );

        const unsubscribeBids = onSnapshot(availableBidsQuery, (snapshot) => {
            setAvailableBids(snapshot.size);
            setLoading(false);
        }, (err) => {
            console.error("Error fetching available bids:", err);
            setError(prev => prev + "\nFailed to load available bids.");
            setLoading(false);
        });

        return () => {
            unsubscribeActive();
            unsubscribeCompleted();
            unsubscribeBids();
        };
    }, [currentUser?.uid]);

    const getStatusBadge = (status) => {
        const statusMap = {
            awaiting_bids: 'primary',
            deal_accepted: 'primary',
            logistics_arranged_by_merchant: 'info',
            lot_shipped_by_merchant: 'info',
            lot_received_by_recycler: 'warning',
            payment_proof_uploaded_by_recycler: 'warning',
            completed: 'success',
        };
        const statusText = status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        return <span className={`badge bg-${statusMap[status] || 'dark'}`}>{statusText}</span>;
    };

    if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;

    return (
        <div className="container-fluid">
            <div className="d-flex justify-content-between flex-wrap flex-md-nowrap align-items-center pt-3 pb-2 mb-3 border-bottom">
                <h1 className="h2">Recycler Dashboard</h1>
                <div className="btn-toolbar mb-2 mb-md-0">
                    <button className="btn btn-sm btn-primary" onClick={() => navigate('/app/recycler/disposal-requests')}>
                        <i className="bi bi-search me-1"></i>Browse Available Lots
                    </button>
                </div>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}

            <div className="row g-4 mb-4">
                <div className="col-md-4">
                    <div className="card text-center h-100">
                        <div className="card-body d-flex flex-column">
                            <i className="bi bi-hammer text-primary" style={{fontSize: '3rem'}}></i>
                            <h5 className="card-title mt-2">Available for Bidding</h5>
                            <p className="card-text fs-1 fw-bold">{availableBids}</p>
                            <div className="mt-auto">
                                <button className="btn btn-primary" onClick={() => navigate('/app/recycler/disposal-requests')}>Browse Lots</button>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-md-4">
                    <div className="card text-center h-100">
                        <div className="card-body d-flex flex-column">
                            <i className="bi bi-truck text-info" style={{fontSize: '3rem'}}></i>
                            <h5 className="card-title mt-2">Active Transactions</h5>
                            <p className="card-text fs-1 fw-bold">{activeLots.length}</p>
                            <div className="mt-auto">
                                <button className="btn btn-primary" onClick={() => document.getElementById('active-lots-table')?.scrollIntoView({ behavior: 'smooth' })}>View Active</button>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-md-4">
                    <div className="card text-center h-100">
                        <div className="card-body d-flex flex-column">
                            <i className="bi bi-check2-circle text-success" style={{fontSize: '3rem'}}></i>
                            <h5 className="card-title mt-2">Completed Transactions</h5>
                            <p className="card-text fs-1 fw-bold">{completedLots.length}</p>
                            <div className="mt-auto">
                                <button className="btn btn-primary" disabled>View History</button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="card">
                <div className="card-header">
                    <h4 className="mb-0"><i className="bi bi-list-check me-2"></i>My Active Disposal Lots</h4>
                </div>
                <div className="card-body p-0">
                    {activeLots.length === 0 ? (
                        <div className="text-center p-5">
                            <i className="bi bi-box-seam" style={{ fontSize: '3rem', color: '#6c757d' }}></i>
                            <h5 className="mt-3">No Active Lots</h5>
                            <p className="text-muted">Lots you win will appear here. Start by bidding on available lots!</p>
                        </div>
                    ) : (
                        <div className="table-responsive">
                            <table className="table table-hover table-sm align-middle mb-0" id="active-lots-table">
                                <thead>
                                    <tr>
                                        <th>Lot ID</th>
                                        <th>Merchant</th>
                                        <th>Status</th>
                                        <th className="text-end">Winning Bid</th>
                                        <th>Last Updated</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {activeLots.map(lot => (
                                        <tr key={lot.id}>
                                            <td><small className="font-monospace">{lot.id.substring(0, 8)}</small></td>
                                            <td>{lot.merchantName}</td>
                                            <td>{getStatusBadge(lot.status)}</td>
                                            <td className="text-end">PHP {lot.winningAmount?.toLocaleString()}</td>
                                            <td>{lot.updatedAt?.toDate().toLocaleDateString()}</td>
                                            <td className="text-end">
                                                <button className="btn btn-sm btn-primary" onClick={() => navigate(`/app/recycler/disposal-request/${lot.id}`)}>
                                                    View Details
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default RecyclerDashboard;