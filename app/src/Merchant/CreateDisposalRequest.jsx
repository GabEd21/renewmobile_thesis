import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, addDoc, writeBatch, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function CreateDisposalRequest({ currentUser }) {
    const navigate = useNavigate();
    const [availableItems, setAvailableItems] = useState([]);
    const [selectedItems, setSelectedItems] = useState(new Set());
    const [manifest, setManifest] = useState([]);
    const [totalWeight, setTotalWeight] = useState(0);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!currentUser?.uid) return;
        setLoading(true);
        const q = query(
            collection(db, "recyclingBin"),
            where("merchantId", "==", currentUser.uid),
            where("status", "==", "available")
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const allItems = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setAvailableItems(allItems);
            setLoading(false);
        }, (err) => {
            console.error("Error fetching available e-waste:", err);
            setError("Failed to load available items.");
            setLoading(false);
        });

        return () => unsubscribe();
    }, [currentUser?.uid]);

    useEffect(() => {
        const newManifest = availableItems.filter(item => selectedItems.has(item.id));
        setManifest(newManifest);
        const newTotalWeight = newManifest.reduce((sum, item) => sum + (item.weight || 0), 0);
        setTotalWeight(newTotalWeight);
    }, [selectedItems, availableItems]);

    const handleSelect = (itemId) => {
        setSelectedItems(prev => {
            const newSet = new Set(prev);
            if (newSet.has(itemId)) {
                newSet.delete(itemId);
            } else {
                newSet.add(itemId);
            }
            return newSet;
        });
    };
    
    const handleSelectAll = () => {
        const allItemIds = new Set(availableItems.map(item => item.id));
        setSelectedItems(allItemIds);
    };

    const handleClearSelection = () => {
        setSelectedItems(new Set());
    };

    const handleProceed = async () => {
        if (manifest.length === 0) {
            setError("Please select at least one item for the disposal lot.");
            return;
        }
        setSubmitting(true);
        setError('');

        const batch = writeBatch(db);
        const newLotRef = doc(collection(db, "disposalLots"));

        const manifestForDb = manifest.map(item => ({
            itemId: item.id,
            description: item.description || item.partType,
            weight: item.weight || 0,
        }));
        
        batch.set(newLotRef, {
            merchantId: currentUser.uid,
            merchantName: currentUser.name,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            status: 'draft',
            manifest: manifestForDb,
            totalWeight: totalWeight,
            solicitedRecyclers: [],
        });

        manifest.forEach(item => {
            const itemRef = doc(db, "recyclingBin", item.id);
            batch.update(itemRef, { status: 'in_lot', lotId: newLotRef.id });
        });

        try {
            await batch.commit();
            navigate(`/app/disposal/select-recyclers/${newLotRef.id}`);
        } catch (err) {
            console.error("Error creating disposal lot:", err);
            setError("Failed to create disposal lot. Please try again.");
            setSubmitting(false);
        }
    };

    if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;

    return (
        <div className="container-fluid">
            <div className="row">
                <div className="col-lg-8">
                    <div className="card">
                        <div className="card-header d-flex justify-content-between align-items-center">
                            <div>
                                <h4 className="mb-0">Build a New Disposal Lot</h4>
                                <p className="text-muted mb-0 small">Select items from your e-waste bin to bundle for sale.</p>
                            </div>
                            <button className="btn btn-sm btn-outline-secondary" onClick={() => navigate('/app/inventory', { state: { activeTab: 'recycled' } })}>
                                <i className="bi bi-arrow-left me-1"></i> Back to Inventory
                            </button>
                        </div>
                        <div className="card-body">
                            {error && <div className="alert alert-danger">{error}</div>}
                            {availableItems.length === 0 ? (
                                <div className="text-center p-5">
                                    <i className="bi bi-recycle" style={{ fontSize: '3rem', color: '#6c757d' }}></i>
                                    <h5 className="mt-3">Your Recycling Bin is Empty</h5>
                                    <p className="text-muted">Add discarded parts or non-repairable devices to your inventory first.</p>
                                    <button className="btn btn-primary" onClick={() => navigate('/app/inventory/add')}>
                                        <i className="bi bi-plus-lg me-1"></i> Add an Item
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div className="d-flex justify-content-end gap-2 mb-3">
                                        <button className="btn btn-sm btn-outline-primary" onClick={handleSelectAll}>Select All</button>
                                        <button className="btn btn-sm btn-outline-secondary" onClick={handleClearSelection}>Clear Selection</button>
                                    </div>
                                    <div className="table-responsive">
                                        <table className="table table-hover table-sm align-middle mb-0">
                                            <thead>
                                                <tr>
                                                    <th style={{width: '5%'}}></th>
                                                    <th>Item Description</th>
                                                    <th className="text-end">Weight (g)</th>
                                                    <th>Date Added</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {availableItems.map(item => (
                                                    <tr key={item.id} onClick={() => handleSelect(item.id)} style={{cursor: 'pointer'}}>
                                                        <td className="text-center"><input type="checkbox" className="form-check-input" checked={selectedItems.has(item.id)} readOnly /></td>
                                                        <td>
                                                            {item.imageUrl && <img src={item.imageUrl} alt={item.description} className="me-2" style={{width: '40px', height: '40px', objectFit: 'cover', borderRadius: '4px'}} />}
                                                            {item.description || item.partType}
                                                        </td>
                                                        <td className="text-end">{item.weight || 'N/A'}</td>
                                                        <td>{item.discardedAt?.toDate().toLocaleDateString()}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
                <div className="col-lg-4">
                    <div className="card sticky-top" style={{ top: '70px' }}>
                        <div className="card-header">
                            <h5 className="mb-0">Disposal Manifest</h5>
                        </div>
                        <div className="card-body">
                            {manifest.length === 0 ? (
                                <div className="text-center text-muted py-4">
                                    <i className="bi bi-list-check" style={{ fontSize: '2rem' }}></i>
                                    <p className="mt-2">Selected items will appear here.</p>
                                </div>
                            ) : (
                                <>
                                    <ul className="list-group list-group-flush mb-3" style={{ maxHeight: '400px', overflowY: 'auto' }}>
                                        {manifest.map(item => (
                                            <li key={item.id} className="list-group-item d-flex justify-content-between px-0">
                                                <span>{item.description || item.partType}</span>
                                                <span className="text-muted">{item.weight}g</span>
                                            </li>
                                        ))}
                                    </ul>
                                    <div className="border-top pt-3">
                                        <p className="d-flex justify-content-between"><strong>Total Items:</strong> <span>{manifest.length}</span></p>
                                        <p className="d-flex justify-content-between"><strong>Total Weight:</strong> <span>{totalWeight.toLocaleString()}g ({ (totalWeight / 1000).toFixed(2) }kg)</span></p>
                                    </div>
                                </>
                            )}
                            <div className="d-grid mt-3">
                                <button
                                    className="btn btn-primary btn-lg"
                                    onClick={handleProceed}
                                    disabled={submitting || manifest.length === 0}
                                >
                                    {submitting ? 'Creating Lot...' : (
                                        <>
                                            <i className="bi bi-arrow-right-circle me-2"></i>
                                            Proceed to Select Recyclers
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default CreateDisposalRequest;