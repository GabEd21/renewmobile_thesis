import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, onSnapshot, collection, query, orderBy, writeBatch, serverTimestamp, getDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebaseConfig';
import TransactionTimeline from '../components/TransactionTimeline';

function DisposalRequestDetailsView({ currentUser }) {
    const { lotId } = useParams();
    const navigate = useNavigate();
    const [lot, setLot] = useState(null);
    const [bids, setBids] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [actionError, setActionError] = useState('');
    
    // Modal and form state
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [logisticsMethod, setLogisticsMethod] = useState('');
    const [meetupLocation, setMeetupLocation] = useState('');
    const [meetupDateTime, setMeetupDateTime] = useState('');
    const [shipmentProofFile, setShipmentProofFile] = useState(null);
    const [shipmentProofPreview, setShipmentProofPreview] = useState('');
    const [shipmentTrackingNumber, setShipmentTrackingNumber] = useState('');

    useEffect(() => {
        if (!lotId) {
            setError("Lot ID is missing.");
            setLoading(false);
            return;
        }
        const lotRef = doc(db, "disposalLots", lotId);
        const unsubscribeLot = onSnapshot(lotRef, (docSnap) => {
            if (docSnap.exists() && docSnap.data().merchantId === currentUser.uid) {
                setLot({ id: docSnap.id, ...docSnap.data() });
            } else {
                setError("Lot not found or you are not authorized to view it.");
                setLot(null);
            }
            setLoading(false);
        }, (err) => {
            setError("Failed to load lot details.");
            setLoading(false);
            console.error(err);
        });

        const bidsQuery = query(collection(lotRef, "bids"), orderBy("createdAt", "desc"));
        const unsubscribeBids = onSnapshot(bidsQuery, (snapshot) => {
            setBids(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        return () => {
            unsubscribeLot();
            unsubscribeBids();
        };
    }, [lotId, currentUser.uid]);

    const handleAcceptBid = async (bid) => {
        if (lot.status !== 'awaiting_bids') {
            setActionError("This lot is no longer accepting bids.");
            return;
        }
        setSubmitting(true);
        setActionError('');

        const batch = writeBatch(db);
        const lotRef = doc(db, "disposalLots", lotId);
        
        const recyclerDocRef = doc(db, "users", bid.recyclerId);
        const recyclerSnap = await getDoc(recyclerDocRef);
        const recyclerShippingAddress = recyclerSnap.exists() ? recyclerSnap.data().shippingAddress : 'Not Provided';

        batch.update(lotRef, {
            status: 'deal_accepted',
            winningBidId: bid.id,
            winningRecyclerId: bid.recyclerId,
            winningRecyclerName: bid.recyclerName,
            recyclerShippingAddress: recyclerShippingAddress,
            winningAmount: bid.bidAmount,
            updatedAt: serverTimestamp()
        });

        bids.forEach(b => {
            const bidRef = doc(lotRef, "bids", b.id);
            batch.update(bidRef, { status: b.id === bid.id ? 'accepted' : 'rejected' });
        });

        const winningRecyclerNotif = doc(collection(db, "notifications"));
        batch.set(winningRecyclerNotif, {
            userId: bid.recyclerId,
            message: `Your bid of PHP ${bid.bidAmount.toLocaleString()} for lot #${lotId.substring(0, 5)} has been accepted by ${currentUser.name}!`,
            link: `/app/recycler/disposal-request/${lotId}`,
            isRead: false,
            timestamp: serverTimestamp()
        });

        bids.filter(b => b.id !== bid.id).forEach(losingBid => {
            const losingRecyclerNotif = doc(collection(db, "notifications"));
            batch.set(losingRecyclerNotif, {
                userId: losingBid.recyclerId,
                message: `Lot #${lotId.substring(0, 5)} has been awarded to another bidder.`,
                link: `/app/recycler/disposal-request/${lotId}`,
                isRead: false,
                timestamp: serverTimestamp()
            });
        });

        try {
            await batch.commit();
        } catch (err) {
            console.error("Error accepting bid:", err);
            setActionError("Failed to accept bid. Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleLogisticsSubmit = async (e) => {
        e.preventDefault();
        setActionError('');
        if (!logisticsMethod) {
            setActionError("Please select a logistics method.");
            return;
        }
        setSubmitting(true);

        const lotRef = doc(db, "disposalLots", lotId);
        const batch = writeBatch(db);
        let newStatus = '';
        let extraData = { logisticsMethod };
        let notificationMessage = '';
        
        if (logisticsMethod === 'Meet-up') {
            if (!meetupLocation || !meetupDateTime) {
                setActionError("Please select a location and propose a date/time for the meet-up.");
                setSubmitting(false);
                return;
            }
            newStatus = 'logistics_arranged_by_merchant';
            extraData = { ...extraData, meetupLocation, meetupDateTime: new Date(meetupDateTime) };
            notificationMessage = `${currentUser.name} has arranged a meet-up for lot #${lotId.substring(0, 5)}.`;
        } else { // Courier
            if (!shipmentProofFile && !shipmentTrackingNumber) {
                setActionError("Please provide a tracking number or a photo of the waybill.");
                setSubmitting(false);
                return;
            }
            newStatus = 'lot_shipped_by_merchant';
            try {
                if (shipmentProofFile) {
                    const storageRef = ref(storage, `disposalProofs/${lotId}/${shipmentProofFile.name}`);
                    const snapshot = await uploadBytes(storageRef, shipmentProofFile);
                    extraData.shipmentProofImageUrl = await getDownloadURL(snapshot.ref);
                }
            } catch (err) {
                setActionError(`File upload failed: ${err.message}`);
                setSubmitting(false);
                return;
            }
            extraData.shipmentTrackingNumber = shipmentTrackingNumber;
            notificationMessage = `${currentUser.name} has shipped the e-waste lot #${lotId.substring(0, 5)}.`;
        }

        batch.update(lotRef, { status: newStatus, updatedAt: serverTimestamp(), ...extraData });
        
        const notifRef = doc(collection(db, "notifications"));
        batch.set(notifRef, {
            userId: lot.winningRecyclerId,
            message: notificationMessage,
            link: `/app/recycler/disposal-request/${lotId}`,
            isRead: false,
            timestamp: serverTimestamp()
        });

        try {
            await batch.commit();
            setIsModalOpen(false);
        } catch (err) {
            setActionError(`Submission failed: ${err.message}`);
        } finally {
            setSubmitting(false);
        }
    };

    const handleCompleteTransaction = async () => {
        setSubmitting(true);
        const batch = writeBatch(db);
        const lotRef = doc(db, "disposalLots", lotId);
        
        batch.update(lotRef, {
            status: 'completed',
            updatedAt: serverTimestamp()
        });

        lot.manifest.forEach(item => {
            const itemRef = doc(db, "recyclingBin", item.itemId);
            batch.update(itemRef, { status: 'sold' });
        });

        const notifRef = doc(collection(db, "notifications"));
        batch.set(notifRef, {
            userId: lot.winningRecyclerId,
            message: `Transaction for lot #${lotId.substring(0,5)} has been completed by ${currentUser.name}.`,
            link: `/app/recycler/disposal-request/${lotId}`,
            isRead: false,
            timestamp: serverTimestamp()
        });

        try {
            await batch.commit();
        } catch (err) {
            console.error("Error completing transaction:", err);
            setError("Failed to complete transaction: " + err.message);
        } finally {
            setSubmitting(false);
        }
    };
    
    const getStatusBadge = (status) => {
        const statusMap = {
            draft: 'secondary',
            awaiting_bids: 'primary',
            deal_accepted: 'primary',
            logistics_arranged_by_merchant: 'primary',
            lot_shipped_by_merchant: 'primary',
            lot_received_by_recycler: 'info',
            payment_proof_uploaded_by_recycler: 'warning',
            completed: 'success',
        };
        const statusText = status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        return <span className={`badge fs-6 bg-${statusMap[status] || 'dark'}`}>{statusText}</span>;
    };

    if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
    if (error) return <div className="alert alert-danger">{error}</div>;
    if (!lot) return null;

    const renderMerchantActions = () => {
        switch (lot.status) {
            case 'deal_accepted':
                return (
                    <div className="alert alert-info">
                        <h5 className="alert-heading">Action Required</h5>
                        <p>The deal has been accepted. Please arrange the logistics for the handover of the e-waste lot.</p>
                        <hr />
                        <button className="btn btn-primary" onClick={() => setIsModalOpen(true)} disabled={submitting}>
                            <i className="bi bi-truck me-2"></i>Arrange Logistics
                        </button>
                    </div>
                );
            case 'payment_proof_uploaded_by_recycler':
                 return (
                    <div className="alert alert-warning">
                        <h5 className="alert-heading">Action Required</h5>
                        <p>The recycler has uploaded proof of payment. Please verify the payment and complete the transaction.</p>
                        <hr />
                        <button className="btn btn-success" onClick={handleCompleteTransaction} disabled={submitting}>
                            <i className="bi bi-check-circle-fill me-2"></i>
                            {submitting ? 'Completing...' : 'Confirm Payment & Complete Transaction'}
                        </button>
                    </div>
                );
            default:
                return <p className="text-muted">No actions are required from you at this stage. The current status is: {getStatusBadge(lot.status)}</p>;
        }
    };
    
    const renderModal = () => (
        <>
            <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
                <div className="modal-dialog modal-dialog-centered">
                    <div className="modal-content">
                        <form onSubmit={handleLogisticsSubmit}>
                            <div className="modal-header"><h5 className="modal-title">Arrange Logistics</h5><button type="button" className="btn-close" onClick={() => setIsModalOpen(false)}></button></div>
                            <div className="modal-body">
                                {actionError && <div className="alert alert-danger">{actionError}</div>}
                                <div className="mb-3"><label className="form-label">Logistics Method</label><select className="form-select" value={logisticsMethod} onChange={(e) => setLogisticsMethod(e.target.value)} required><option value="" disabled>Select...</option><option value="Meet-up">Meet-up</option><option value="Courier">Courier</option></select></div>
                                {logisticsMethod === 'Meet-up' && (<>
                                    <div className="mb-3"><label className="form-label">Meet-up Location</label><input type="text" className="form-control" value={meetupLocation} onChange={(e) => setMeetupLocation(e.target.value)} required placeholder="e.g., Warehouse Address" /></div>
                                    <div className="mb-3"><label className="form-label">Proposed Date & Time</label><input type="datetime-local" className="form-control" value={meetupDateTime} onChange={(e) => setMeetupDateTime(e.target.value)} required /></div>
                                </>)}
                                {logisticsMethod === 'Courier' && (<>
                                    <div className="alert alert-info"><h6>Shipping Address</h6><p className="mb-0">{lot.recyclerShippingAddress || 'Recycler Address Not Provided'}</p></div>
                                    <div className="mb-3"><label className="form-label">Tracking Number</label><input type="text" className="form-control" value={shipmentTrackingNumber} onChange={(e) => setShipmentTrackingNumber(e.target.value)} /></div>
                                    <div className="mb-3"><label className="form-label">Photo of Waybill/Receipt</label><input type="file" className="form-control" accept="image/*" onChange={(e) => { const f = e.target.files[0]; if(f) { setShipmentProofFile(f); setShipmentProofPreview(URL.createObjectURL(f)); } }} />{shipmentProofPreview && <img src={shipmentProofPreview} alt="Preview" className="img-fluid rounded mt-2" style={{maxHeight: '200px'}}/>}</div>
                                </>)}
                            </div>
                            <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={submitting}><i className="bi bi-send me-2"></i>{submitting ? 'Submitting...' : 'Submit'}</button></div>
                        </form>
                    </div>
                </div>
            </div>
            <div className="modal-backdrop fade show"></div>
        </>
    );

    return (
        <div>
            <button className="btn btn-outline-secondary mb-3" onClick={() => navigate('/app/disposal-requests')}>
                <i className="bi bi-arrow-left me-1"></i> Back to Dashboard
            </button>
            
            <div className="card mb-3">
                <div className="card-header">
                    <div className="d-flex justify-content-between align-items-center">
                        <h4 className="mb-0">Disposal Lot Details</h4>
                        {getStatusBadge(lot.status)}
                    </div>
                </div>
                <div className="card-body">
                    <TransactionTimeline status={lot.status} requestType="disposal_lot" />
                    <div className="row mt-3">
                        <div className="col-md-4">
                            <p className="mb-1"><small className="text-muted">Lot ID</small></p>
                            <p className="font-monospace">{lot.id}</p>
                        </div>
                        <div className="col-md-4">
                            <p className="mb-1"><small className="text-muted">Total Weight</small></p>
                            <p><strong>{lot.totalWeight}g</strong> ({(lot.totalWeight / 1000).toFixed(2)}kg)</p>
                        </div>
                        <div className="col-md-4">
                            <p className="mb-1"><small className="text-muted">Date Created</small></p>
                            <p>{lot.createdAt?.toDate().toLocaleString()}</p>
                        </div>
                    </div>
                    {lot.status !== 'awaiting_bids' && lot.winningAmount && (
                        <div className="alert alert-success mt-3">
                            <strong>Winning Bid:</strong> PHP {lot.winningAmount.toLocaleString()} from <strong>{lot.winningRecyclerName || 'Recycler'}</strong>.
                        </div>
                    )}
                </div>
                <div className="card-footer">
                    <h5 className="mb-3">Actions</h5>
                    {renderMerchantActions()}
                </div>
            </div>

            <div className="row">
                <div className="col-md-6">
                    <div className="card mb-3">
                        <div className="card-header"><h5>Lot Manifest ({lot.manifest.length} items)</h5></div>
                        <ul className="list-group list-group-flush">{lot.manifest.map((item, index) => (<li key={index} className="list-group-item d-flex justify-content-between align-items-center">{item.description} <span className="badge bg-secondary rounded-pill">{item.weight}g</span></li>))}</ul>
                    </div>
                    {(lot.logisticsMethod || lot.shipmentProofImageUrl || lot.recyclerReceiptProofImageUrl || lot.recyclerPaymentProofImageUrl) && (
                        <div className="card mb-3">
                            <div className="card-header"><h5>Logistics & Proofs</h5></div>
                            <div className="card-body">
                                {lot.logisticsMethod && <p><strong>Method:</strong> {lot.logisticsMethod}</p>}
                                {lot.meetupLocation && <p><strong>Meet-up Location:</strong> {lot.meetupLocation}</p>}
                                {lot.meetupDateTime && <p><strong>Meet-up Time:</strong> {lot.meetupDateTime.toDate().toLocaleString()}</p>}
                                {lot.shipmentTrackingNumber && <p><strong>Tracking #:</strong> {lot.shipmentTrackingNumber}</p>}
                                {lot.shipmentProofImageUrl && (<div className="mb-3"><h6>Your Shipment Proof</h6><a href={lot.shipmentProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={lot.shipmentProofImageUrl} alt="Shipment Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                                {lot.recyclerReceiptProofImageUrl && (<div className="mb-3"><h6>Recycler's Receipt Proof</h6><a href={lot.recyclerReceiptProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={lot.recyclerReceiptProofImageUrl} alt="Receipt Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                                {lot.recyclerPaymentProofImageUrl && (<div className="mb-3"><h6>Recycler's Payment Proof</h6><a href={lot.recyclerPaymentProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={lot.recyclerPaymentProofImageUrl} alt="Payment Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                            </div>
                        </div>
                    )}
                </div>
                <div className="col-md-6">
                    <div className="card mb-3">
                        <div className="card-header"><h5>Bids Received ({bids.length})</h5></div>
                        <div className="card-body">
                            {actionError && <div className="alert alert-danger">{actionError}</div>}
                            {bids.length === 0 && <p className="text-muted">No bids have been placed on this lot yet.</p>}
                            <ul className="list-group">
                                {bids.map(bid => (
                                    <li key={bid.id} className={`list-group-item ${bid.status === 'accepted' ? 'list-group-item-success' : (bid.status === 'rejected' ? 'list-group-item-danger' : '')}`}>
                                        <div className="d-flex w-100 justify-content-between">
                                            <div>
                                                <h6 className="mb-1">PHP {bid.bidAmount.toLocaleString()}</h6>
                                                <p className="mb-1">From: <strong>{bid.recyclerName}</strong></p>
                                                <small className="text-muted">Received: {bid.createdAt?.toDate().toLocaleString()}</small>
                                            </div>
                                            <div className="text-end">
                                                {lot.status === 'awaiting_bids' && (<button className="btn btn-sm btn-success" onClick={() => handleAcceptBid(bid)} disabled={submitting}><i className="bi bi-check-lg me-1"></i>{submitting ? '...' : 'Accept'}</button>)}
                                                {bid.status === 'accepted' && <span className="badge bg-success fs-6">Accepted</span>}
                                                {bid.status === 'rejected' && <span className="badge bg-danger fs-6">Rejected</span>}
                                            </div>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
            {isModalOpen && renderModal()}
        </div>
    );
}

export default DisposalRequestDetailsView;