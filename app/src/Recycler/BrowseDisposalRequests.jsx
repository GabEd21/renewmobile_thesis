import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function BrowseDisposalRequests({ currentUser }) {
    const navigate = useNavigate();
    const [lots, setLots] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!currentUser?.uid) return;
        setLoading(true);
        const q = query(
            collection(db, "disposalLots"),
            where("status", "==", "awaiting_bids"),
            where("solicitedRecyclers", "array-contains", currentUser.uid),
            orderBy("createdAt", "desc")
        );
        const unsubscribe = onSnapshot(q, (snapshot) => {
            setLots(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            setLoading(false);
        }, (err) => {
            console.error("Error fetching disposal lots:", err);
            setError("Failed to load available lots.");
            setLoading(false);
        });
        return () => unsubscribe();
    }, [currentUser?.uid]);

    if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;

    return (
        <div className="container-fluid">
            <div className="d-flex justify-content-between align-items-center mb-4">
                <div>
                    <h2 className="mb-0">Browse Available Lots</h2>
                    <p className="text-muted mb-0">You have been invited to bid on the following e-waste lots.</p>
                </div>
                <button className="btn btn-outline-secondary" onClick={() => navigate('/app/recycler/dashboard')}>
                    <i className="bi bi-arrow-left me-1"></i> Back to Dashboard
                </button>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}

            {lots.length === 0 && !loading ? (
                <div className="card">
                    <div className="card-body text-center p-5">
                        <i className="bi bi-recycle" style={{ fontSize: '4rem', color: '#6c757d' }}></i>
                        <h4 className="mt-3">No New Lots Available</h4>
                        <p className="text-muted">There are currently no new disposal lots for you to bid on. Check back later!</p>
                    </div>
                </div>
            ) : (
                <div className="row">
                    {lots.map(lot => (
                        <div key={lot.id} className="col-md-6 col-lg-4 mb-4">
                            <div className="card h-100 shadow-sm">
                                <div className="card-header bg-light">
                                    <h6 className="mb-0">Lot from: <span className="fw-bold">{lot.merchantName}</span></h6>
                                    <small className="text-muted">Posted: {lot.createdAt?.toDate().toLocaleDateString()}</small>
                                </div>
                                <div className="card-body d-flex flex-column">
                                    <div className="row text-center mb-3">
                                        <div className="col">
                                            <h5 className="mb-0">{lot.manifest.length}</h5>
                                            <small className="text-muted">Items</small>
                                        </div>
                                        <div className="col border-start">
                                            <h5 className="mb-0">{(lot.totalWeight / 1000).toFixed(2)} kg</h5>
                                            <small className="text-muted">Total Weight</small>
                                        </div>
                                    </div>
                                    <p className="font-monospace small text-muted">ID: {lot.id}</p>
                                    <div className="mt-auto d-grid">
                                        <button
                                            className="btn btn-primary"
                                            onClick={() => navigate(`/app/recycler/disposal-request/${lot.id}`)}
                                        >
                                            <i className="bi bi-hammer me-2"></i>View & Place Bid
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export default BrowseDisposalRequests;