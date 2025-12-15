import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, onSnapshot, collection, addDoc, query, where, writeBatch, serverTimestamp, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebaseConfig';
import TransactionTimeline from '../components/TransactionTimeline';

function RecyclerDisposalRequestDetailsView({ currentUser }) {
    const { lotId } = useParams();
    const navigate = useNavigate();
    const [lot, setLot] = useState(null);
    const [myBid, setMyBid] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [actionError, setActionError] = useState('');

    // State for modals and forms
    const [isBidModalOpen, setIsBidModalOpen] = useState(false);
    const [bidAmount, setBidAmount] = useState('');

    const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
    const [receiptProofFile, setReceiptProofFile] = useState(null);
    const [receiptProofPreview, setReceiptProofPreview] = useState('');
    
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [paymentProofFile, setPaymentProofFile] = useState(null);
    const [paymentProofPreview, setPaymentProofPreview] = useState('');


    useEffect(() => {
        if (!lotId || !currentUser?.uid) {
            setError("Lot ID or User ID is missing.");
            setLoading(false);
            return;
        }

        const lotRef = doc(db, "disposalLots", lotId);
        const unsubscribeLot = onSnapshot(lotRef, (docSnap) => {
            if (docSnap.exists()) {
                const lotData = { id: docSnap.id, ...docSnap.data() };
                // Basic authorization: check if user was solicited or won the bid
                if (lotData.solicitedRecyclers?.includes(currentUser.uid) || lotData.winningRecyclerId === currentUser.uid) {
                    setLot(lotData);
                } else {
                    setError("You are not authorized to view this lot.");
                }
            } else {
                setError("Lot not found.");
            }
            setLoading(false);
        }, (err) => {
            setError("Failed to load lot details.");
            console.error(err);
            setLoading(false);
        });

        // Fetch this recycler's bid on this lot
        const bidsQuery = query(collection(lotRef, "bids"), where("recyclerId", "==", currentUser.uid));
        const unsubscribeBid = onSnapshot(bidsQuery, (snapshot) => {
            if (!snapshot.empty) {
                setMyBid({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() });
            } else {
                setMyBid(null);
            }
        });

        return () => {
            unsubscribeLot();
            unsubscribeBid();
        };
    }, [lotId, currentUser?.uid]);

    const handlePlaceBid = async (e) => {
        e.preventDefault();
        if (!bidAmount || isNaN(bidAmount) || Number(bidAmount) <= 0) {
            setActionError("Please enter a valid bid amount.");
            return;
        }
        setSubmitting(true);
        setActionError('');

        try {
            const bidsColRef = collection(db, "disposalLots", lotId, "bids");
            await addDoc(bidsColRef, {
                recyclerId: currentUser.uid,
                recyclerName: currentUser.name,
                bidAmount: Number(bidAmount),
                createdAt: serverTimestamp(),
                status: 'pending'
            });
            setIsBidModalOpen(false);
            setBidAmount('');
        } catch (err) {
            console.error("Error placing bid:", err);
            setActionError("Failed to place bid. Please try again.");
        } finally {
            setSubmitting(false);
        }
    };
    
    const handleConfirmReceipt = async (e) => {
        e.preventDefault();
        if (!receiptProofFile) {
            setActionError("A photo proof of receipt is mandatory.");
            return;
        }
        setSubmitting(true);
        setActionError('');

        try {
            const lotRef = doc(db, "disposalLots", lotId);
            const storageRef = ref(storage, `disposalReceipts/${lotId}/${receiptProofFile.name}`);
            const snapshot = await uploadBytes(storageRef, receiptProofFile);
            const imageUrl = await getDownloadURL(snapshot.ref);

            const batch = writeBatch(db);
            batch.update(lotRef, {
                status: 'lot_received_by_recycler',
                recyclerReceiptProofImageUrl: imageUrl,
                updatedAt: serverTimestamp()
            });
            
            const notifRef = doc(collection(db, "notifications"));
            batch.set(notifRef, {
                userId: lot.merchantId,
                message: `${currentUser.name} has confirmed receipt of lot #${lotId.substring(0,5)}.`,
                link: `/app/disposal-request/${lotId}`,
                isRead: false,
                timestamp: serverTimestamp()
            });

            await batch.commit();
            setIsReceiptModalOpen(false);
        } catch (err) {
            console.error("Error confirming receipt:", err);
            setActionError("Failed to confirm receipt. " + err.message);
        } finally {
            setSubmitting(false);
        }
    };
    
    const handleUploadPaymentProof = async (e) => {
        e.preventDefault();
        if (!paymentProofFile) {
            setActionError("A photo proof of payment is mandatory.");
            return;
        }
        setSubmitting(true);
        setActionError('');

        try {
            const lotRef = doc(db, "disposalLots", lotId);
            const storageRef = ref(storage, `paymentProofs/${lotId}/${paymentProofFile.name}`);
            const snapshot = await uploadBytes(storageRef, paymentProofFile);
            const imageUrl = await getDownloadURL(snapshot.ref);

            const batch = writeBatch(db);
            batch.update(lotRef, {
                status: 'payment_proof_uploaded_by_recycler',
                recyclerPaymentProofImageUrl: imageUrl,
                updatedAt: serverTimestamp()
            });
            
            const notifRef = doc(collection(db, "notifications"));
            batch.set(notifRef, {
                userId: lot.merchantId,
                message: `${currentUser.name} has uploaded payment proof for lot #${lotId.substring(0,5)}.`,
                link: `/app/disposal-request/${lotId}`,
                isRead: false,
                timestamp: serverTimestamp()
            });

            await batch.commit();
            setIsPaymentModalOpen(false);
        } catch (err) {
            console.error("Error uploading payment proof:", err);
            setActionError("Failed to upload proof. " + err.message);
        } finally {
            setSubmitting(false);
        }
    };


    const getStatusBadge = (status) => {
        const statusMap = {
            draft: 'secondary',
            awaiting_bids: 'primary',
            deal_accepted: 'success',
            logistics_arranged_by_merchant: 'info',
            lot_shipped_by_merchant: 'info',
            lot_received_by_recycler: 'primary',
            payment_proof_uploaded_by_recycler: 'warning',
            completed: 'success',
        };
        const statusText = status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        return <span className={`badge fs-6 bg-${statusMap[status] || 'dark'}`}>{statusText}</span>;
    };

    if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
    if (error) return <div className="alert alert-danger">{error}</div>;
    if (!lot) return null;

    const renderRecyclerActions = () => {
        if (lot.status === 'awaiting_bids') {
            if (myBid) {
                return (
                    <div className="alert alert-info">
                        <h5 className="alert-heading">Bid Submitted</h5>
                        <p>You have submitted a bid of <strong>PHP {myBid.bidAmount.toLocaleString()}</strong> on {myBid.createdAt?.toDate().toLocaleString()}.</p>
                        <p className="mb-0">The merchant is currently reviewing bids. You will be notified of the outcome.</p>
                    </div>
                );
            }
            return (
                <div className="alert alert-primary">
                    <h5 className="alert-heading">Action Required</h5>
                    <p>This lot is available for bidding. Submit your best offer.</p>
                    <hr />
                    <button className="btn btn-primary" onClick={() => setIsBidModalOpen(true)}>
                        <i className="bi bi-hammer me-2"></i>Place a Bid
                    </button>
                </div>
            );
        }
        
        if (lot.winningRecyclerId !== currentUser.uid) {
            return (
                <div className="alert alert-secondary">
                    <h5 className="alert-heading">Lot Awarded</h5>
                    <p className="mb-0">This lot has been awarded to another recycler. Thank you for your interest.</p>
                </div>
            );
        }

        switch (lot.status) {
            case 'deal_accepted':
            case 'logistics_arranged_by_merchant':
            case 'lot_shipped_by_merchant':
                return (
                    <div className="alert alert-info">
                        <h5 className="alert-heading">Action Required</h5>
                        <p>Please wait for the e-waste lot to arrive. Once you have received and verified it, please confirm receipt below.</p>
                        <hr />
                        <button className="btn btn-primary" onClick={() => setIsReceiptModalOpen(true)} disabled={submitting}>
                            <i className="bi bi-box-arrow-in-down me-2"></i>Confirm Receipt & Upload Proof
                        </button>
                    </div>
                );
            case 'lot_received_by_recycler':
                return (
                    <div className="alert alert-warning">
                        <h5 className="alert-heading">Action Required</h5>
                        <p>You have confirmed receipt of the lot. Please proceed with the payment of <strong>PHP {lot.winningAmount.toLocaleString()}</strong> to the merchant and upload proof of payment.</p>
                        <hr />
                        <button className="btn btn-warning" onClick={() => setIsPaymentModalOpen(true)} disabled={submitting}>
                            <i className="bi bi-wallet2 me-2"></i>Upload Payment Proof
                        </button>
                    </div>
                );
             case 'payment_proof_uploaded_by_recycler':
                 return (
                    <div className="alert alert-success">
                        <h5 className="alert-heading">Payment Proof Submitted</h5>
                        <p className="mb-0">The merchant is now verifying your payment. The transaction will be marked as complete upon their confirmation.</p>
                    </div>
                );
            case 'completed':
                return (
                    <div className="alert alert-success">
                        <h5 className="alert-heading">Transaction Completed!</h5>
                        <p className="mb-0">This transaction has been successfully completed.</p>
                    </div>
                );
            default:
                return <p className="text-muted">No actions are required from you at this stage. The current status is: {getStatusBadge(lot.status)}</p>;
        }
    };

    const renderModal = () => {
        if (isBidModalOpen) return (
            <>
                <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content">
                            <form onSubmit={handlePlaceBid}>
                                <div className="modal-header"><h5 className="modal-title">Place Your Bid</h5><button type="button" className="btn-close" onClick={() => setIsBidModalOpen(false)}></button></div>
                                <div className="modal-body">
                                    {actionError && <div className="alert alert-danger">{actionError}</div>}
                                    <div className="mb-3"><label htmlFor="bidAmount" className="form-label">Bid Amount (PHP)</label><div className="input-group"><span className="input-group-text">PHP</span><input type="number" id="bidAmount" className="form-control" value={bidAmount} onChange={(e) => setBidAmount(e.target.value)} required min="1" step="any" placeholder="e.g., 5000" /></div></div>
                                </div>
                                <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setIsBidModalOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={submitting}><i className="bi bi-send me-2"></i>{submitting ? 'Submitting...' : 'Submit Bid'}</button></div>
                            </form>
                        </div>
                    </div>
                </div>
                <div className="modal-backdrop fade show"></div>
            </>
        );
        if (isReceiptModalOpen) return (
            <>
                <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content">
                            <form onSubmit={handleConfirmReceipt}>
                                <div className="modal-header"><h5 className="modal-title">Confirm Lot Receipt</h5><button type="button" className="btn-close" onClick={() => setIsReceiptModalOpen(false)}></button></div>
                                <div className="modal-body">
                                    {actionError && <div className="alert alert-danger">{actionError}</div>}
                                    <p>Please upload a clear photo of the received lot as proof.</p>
                                    <div className="mb-3"><label className="form-label">Photo of Received Lot</label><input type="file" className="form-control" accept="image/*" onChange={(e) => { const f = e.target.files[0]; if(f) { setReceiptProofFile(f); setReceiptProofPreview(URL.createObjectURL(f)); } }} required />{receiptProofPreview && <img src={receiptProofPreview} alt="Preview" className="img-fluid rounded mt-2" style={{maxHeight: '200px'}}/>}</div>
                                </div>
                                <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setIsReceiptModalOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={submitting}><i className="bi bi-check-circle me-2"></i>{submitting ? 'Confirming...' : 'Confirm Receipt'}</button></div>
                            </form>
                        </div>
                    </div>
                </div>
                <div className="modal-backdrop fade show"></div>
            </>
        );
        if (isPaymentModalOpen) return (
            <>
                <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content">
                            <form onSubmit={handleUploadPaymentProof}>
                                <div className="modal-header"><h5 className="modal-title">Upload Payment Proof</h5><button type="button" className="btn-close" onClick={() => setIsPaymentModalOpen(false)}></button></div>
                                <div className="modal-body">
                                    {actionError && <div className="alert alert-danger">{actionError}</div>}
                                    <p>Please upload a clear screenshot or photo of your payment transaction receipt.</p>
                                    <div className="mb-3"><label className="form-label">Proof of Payment</label><input type="file" className="form-control" accept="image/*" onChange={(e) => { const f = e.target.files[0]; if(f) { setPaymentProofFile(f); setPaymentProofPreview(URL.createObjectURL(f)); } }} required />{paymentProofPreview && <img src={paymentProofPreview} alt="Preview" className="img-fluid rounded mt-2" style={{maxHeight: '200px'}}/>}</div>
                                </div>
                                <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setIsPaymentModalOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={submitting}><i className="bi bi-upload me-2"></i>{submitting ? 'Uploading...' : 'Upload Proof'}</button></div>
                            </form>
                        </div>
                    </div>
                </div>
                <div className="modal-backdrop fade show"></div>
            </>
        );
        return null;
    };

    return (
        <div>
            <button className="btn btn-outline-secondary mb-3" onClick={() => navigate(-1)}>
                <i className="bi bi-arrow-left me-1"></i> Back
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
                    <div className="row mt-4">
                        <div className="col-md-4">
                            <p className="mb-1"><small className="text-muted">Lot ID</small></p>
                            <p className="font-monospace">{lot.id}</p>
                        </div>
                        <div className="col-md-4">
                            <p className="mb-1"><small className="text-muted">Merchant</small></p>
                            <p><strong>{lot.merchantName}</strong></p>
                        </div>
                        <div className="col-md-4">
                            <p className="mb-1"><small className="text-muted">Total Weight</small></p>
                            <p><strong>{lot.totalWeight}g</strong> ({(lot.totalWeight / 1000).toFixed(2)}kg)</p>
                        </div>
                    </div>
                    {lot.winningAmount && (
                        <div className={`alert mt-3 ${lot.winningRecyclerId === currentUser.uid ? 'alert-success' : 'alert-secondary'}`}>
                            <strong>Winning Bid:</strong> PHP {lot.winningAmount.toLocaleString()}
                            {lot.winningRecyclerId === currentUser.uid && " (Your Bid)"}
                        </div>
                    )}
                </div>
                <div className="card-footer">
                    <h5 className="mb-3">Actions</h5>
                    {renderRecyclerActions()}
                </div>
            </div>

            <div className="row">
                <div className="col-md-6">
                    <div className="card mb-3">
                        <div className="card-header"><h5>Lot Manifest ({lot.manifest.length} items)</h5></div>
                        <ul className="list-group list-group-flush">{lot.manifest.map((item, index) => (<li key={index} className="list-group-item d-flex justify-content-between align-items-center">{item.description} <span className="badge bg-secondary rounded-pill">{item.weight}g</span></li>))}</ul>
                    </div>
                </div>
                <div className="col-md-6">
                    <div className="card mb-3">
                        <div className="card-header"><h5>Logistics & Proofs</h5></div>
                        <div className="card-body">
                           {lot.logisticsMethod && <p><strong>Method:</strong> {lot.logisticsMethod}</p>}
                           {lot.logisticsMethod === 'Meet-up' && (
                                <>
                                    <p><strong>Meet-up Location:</strong> {lot.meetupLocation}</p>
                                    <p><strong>Meet-up Time:</strong> {lot.meetupDateTime?.toDate().toLocaleString()}</p>
                                </>
                           )}
                           {lot.logisticsMethod === 'Courier' && (
                                <>
                                    <p><strong>Shipping Address Provided:</strong> {lot.recyclerShippingAddress || 'N/A'}</p>
                                    <p><strong>Tracking #:</strong> {lot.shipmentTrackingNumber || 'Not provided yet'}</p>
                                </>
                           )}
                           <hr/>
                           {lot.shipmentProofImageUrl && (<div className="mb-3"><h6>Merchant's Shipment Proof</h6><a href={lot.shipmentProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={lot.shipmentProofImageUrl} alt="Shipment Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                           {lot.recyclerReceiptProofImageUrl && (<div className="mb-3"><h6>Your Receipt Proof</h6><a href={lot.recyclerReceiptProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={lot.recyclerReceiptProofImageUrl} alt="Receipt Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                           {lot.recyclerPaymentProofImageUrl && (<div className="mb-3"><h6>Your Payment Proof</h6><a href={lot.recyclerPaymentProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={lot.recyclerPaymentProofImageUrl} alt="Payment Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                           {!lot.shipmentProofImageUrl && !lot.recyclerReceiptProofImageUrl && !lot.recyclerPaymentProofImageUrl && <p className="text-muted">No proofs have been uploaded yet.</p>}
                        </div>
                    </div>
                </div>
            </div>
            {renderModal()}
        </div>
    );
}

export default RecyclerDisposalRequestDetailsView;