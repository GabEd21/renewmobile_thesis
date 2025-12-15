import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function DisposalRequestsDashboard({ currentUser }) {
    const navigate = useNavigate();
    const [lots, setLots] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!currentUser?.uid) return;
        setLoading(true);
        const q = query(
            collection(db, "disposalLots"),
            where("merchantId", "==", currentUser.uid),
            orderBy("createdAt", "desc")
        );
        const unsubscribe = onSnapshot(q, (snapshot) => {
            setLots(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            setLoading(false);
        }, (err) => {
            console.error("Error fetching disposal lots:", err);
            setError("Failed to load your disposal lots.");
            setLoading(false);
        });
        return () => unsubscribe();
    }, [currentUser?.uid]);

    const getStatusBadge = (status) => {
        const statusMap = {
            draft: 'secondary',
            awaiting_bids: 'primary',
            deal_accepted: 'primary', // In-progress
            logistics_arranged_by_merchant: 'primary', // In-progress
            lot_shipped_by_merchant: 'primary', // In-progress
            lot_received_by_recycler: 'info', // Transitional state
            payment_proof_uploaded_by_recycler: 'warning', // Action needed
            completed: 'success',
        };
        const statusText = status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        return <span className={`badge bg-${statusMap[status] || 'dark'}`}>{statusText}</span>;
    };

    if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;

    return (
        <div className="card">
            <div className="card-header d-flex justify-content-between align-items-center">
                <h4 className="mb-0">My E-Waste Disposal Lots</h4>
                <button className="btn btn-primary" onClick={() => navigate('/app/disposal/create')}>
                    <i className="bi bi-plus-lg me-1"></i> Create New Lot
                </button>
            </div>
            <div className="card-body">
                {error && <div className="alert alert-danger">{error}</div>}
                {lots.length === 0 && !loading ? (
                    <div className="text-center p-5">
                        <i className="bi bi-box-seam" style={{ fontSize: '3rem', color: '#6c757d' }}></i>
                        <h5 className="mt-3">No Disposal Lots Found</h5>
                        <p className="text-muted">Bundle items from your recycling bin into a lot to sell to recyclers.</p>
                        <button className="btn btn-primary mt-2" onClick={() => navigate('/app/inventory', { state: { activeTab: 'recycled' } })}>
                            <i className="bi bi-recycle me-2"></i>Go to Recycling Bin
                        </button>
                    </div>
                ) : (
                    <div className="table-responsive">
                        <table className="table table-hover table-sm align-middle">
                            <thead>
                                <tr>
                                    <th>Lot ID</th>
                                    <th>Created</th>
                                    <th className="text-end">Weight (kg)</th>
                                    <th className="text-end">Items</th>
                                    <th>Status</th>
                                    <th className="text-end">Winning Bid</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {lots.map(lot => (
                                    <tr key={lot.id}>
                                        <td><small className="font-monospace">{lot.id.substring(0, 8)}</small></td>
                                        <td>{lot.createdAt?.toDate().toLocaleDateString()}</td>
                                        <td className="text-end">{(lot.totalWeight / 1000).toFixed(2)}</td>
                                        <td className="text-end">{lot.manifest.length}</td>
                                        <td>{getStatusBadge(lot.status)}</td>
                                        <td className="text-end">{lot.winningAmount ? `PHP ${lot.winningAmount.toLocaleString()}` : <span className="text-muted">N/A</span>}</td>
                                        <td className="text-end">
                                            <button className="btn btn-sm btn-primary" onClick={() => navigate(`/app/disposal-request/${lot.id}`)}>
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
    );
}

export default DisposalRequestsDashboard;