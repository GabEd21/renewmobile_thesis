import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { collection, getDocs, query, where, doc, writeBatch } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function SelectRecyclers({ currentUser }) {
    const { lotId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const lotDetails = location.state?.lotDetails;

    const [recyclers, setRecyclers] = useState([]);
    const [selectedRecyclers, setSelectedRecyclers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const fetchRecyclers = async () => {
            setLoading(true);
            try {
                const q = query(collection(db, "users"), where("role", "==", "recycler"));
                const querySnapshot = await getDocs(q);
                const recyclerList = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                setRecyclers(recyclerList);
            } catch (err) {
                console.error("Error fetching recyclers:", err);
                setError("Failed to load recyclers.");
            } finally {
                setLoading(false);
            }
        };
        fetchRecyclers();
    }, []);

    const handleRecyclerSelection = (e) => {
        const { value, checked } = e.target;
        if (checked) {
            setSelectedRecyclers(prev => [...prev, value]);
        } else {
            setSelectedRecyclers(prev => prev.filter(id => id !== value));
        }
    };

    const handleSubmit = async () => {
        if (selectedRecyclers.length === 0) {
            setError("Please select at least one recycler to invite.");
            return;
        }
        setSubmitting(true);
        setError('');
        try {
            const batch = writeBatch(db);
            const lotRef = doc(db, "disposalLots", lotId);
            
            batch.update(lotRef, {
                solicitedRecyclers: selectedRecyclers,
                status: 'awaiting_bids',
            });

            // Notify selected recyclers
            selectedRecyclers.forEach(recyclerId => {
                const notifRef = doc(collection(db, "notifications"));
                batch.set(notifRef, {
                    userId: recyclerId,
                    message: `You have been invited by ${currentUser.name} to bid on a new e-waste lot.`,
                    link: `/app/recycler/disposal-requests`,
                    isRead: false,
                    timestamp: new Date()
                });
            });

            await batch.commit();
            navigate(`/app/disposal-request/${lotId}`);
        } catch (err) {
            console.error("Error submitting selection:", err);
            setError("Failed to submit selection. Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
    
    return (
        <div className="container-fluid">
            <div className="d-flex justify-content-between align-items-center mb-4">
                <div>
                    <h2 className="mb-0">Select Recyclers to Invite</h2>
                    <p className="text-muted mb-0">Choose which recyclers to notify about this disposal lot.</p>
                </div>
                <button className="btn btn-outline-secondary" onClick={() => navigate(-1)}>
                    <i className="bi bi-arrow-left me-1"></i> Back to Lot
                </button>
            </div>
            
            {error && <div className="alert alert-danger">{error}</div>}

            <div className="row">
                {recyclers.map(recycler => (
                    <div key={recycler.id} className="col-md-6 col-lg-4 mb-4">
                        <div className="card h-100 shadow-sm">
                            <div className="card-header bg-light">
                                <div className="form-check">
                                    <input
                                        className="form-check-input"
                                        type="checkbox"
                                        value={recycler.id}
                                        id={`recycler-${recycler.id}`}
                                        checked={selectedRecyclers.includes(recycler.id)}
                                        onChange={handleRecyclerSelection}
                                        style={{transform: 'scale(1.2)'}}
                                    />
                                    <label className="form-check-label fw-bold" htmlFor={`recycler-${recycler.id}`}>
                                        {recycler.name}
                                    </label>
                                </div>
                            </div>
                            <div className="card-body">
                                {recycler.specializedMaterials && recycler.specializedMaterials.length > 0 ? (
                                    <>
                                        <h6 className="card-subtitle mb-2 text-muted">Specializes in:</h6>
                                        <p>
                                            {recycler.specializedMaterials.map(material => (
                                                <span key={material} className="badge bg-info text-dark me-1 mb-1">{material}</span>
                                            ))}
                                        </p>
                                    </>
                                ) : (
                                     <p className="text-muted fst-italic small">No specializations listed.</p>
                                )}
                                {recycler.certifications && (
                                    <>
                                        <h6 className="card-subtitle mb-2 mt-3 text-muted">Certifications:</h6>
                                        <p className="small">{recycler.certifications}</p>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            
            <div className="position-sticky bottom-0 bg-body-tertiary p-3 mt-4 border-top">
                <div className="d-flex justify-content-end align-items-center">
                    <span className="me-3"><strong>{selectedRecyclers.length}</strong> recycler(s) selected</span>
                    <button className="btn btn-primary btn-lg" onClick={handleSubmit} disabled={submitting || selectedRecyclers.length === 0}>
                        {submitting ? 'Submitting...' : <><i className="bi bi-send-fill me-2"></i>Invite Selected Recyclers</>}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default SelectRecyclers;