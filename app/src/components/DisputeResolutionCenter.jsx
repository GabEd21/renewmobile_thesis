import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, onSnapshot, updateDoc, serverTimestamp, collection, addDoc, query, orderBy, writeBatch, getDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function DisputeResolutionCenter({ currentUser, db }) {
  const { disputeId } = useParams();
  const navigate = useNavigate();

  const [dispute, setDispute] = useState(null);
  const [serviceRequest, setServiceRequest] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessageText, setNewMessageText] = useState('');
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const messagesEndRef = useRef(null);
  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  useEffect(scrollToBottom, [messages]);

  useEffect(() => {
    if (!disputeId) {
      setError("Dispute ID is missing.");
      setLoading(false);
      return;
    }

    setLoading(true);
    const disputeDocRef = doc(db, "disputes", disputeId);

    const unsubscribeDispute = onSnapshot(disputeDocRef, async (disputeSnap) => {
      if (disputeSnap.exists()) {
        const disputeData = { id: disputeSnap.id, ...disputeSnap.data() };

        // Authorization check
        if (currentUser.role !== 'admin' && currentUser.uid !== disputeData.customerId && currentUser.uid !== disputeData.merchantId) {
            setError("You are not authorized to view this dispute.");
            setLoading(false);
            return;
        }

        setDispute(disputeData);

        // Fetch related service request
        const serviceRequestDocRef = doc(db, "serviceRequests", disputeData.serviceRequestId);
        const srSnap = await getDoc(serviceRequestDocRef);
        if (srSnap.exists()) {
            setServiceRequest({ id: srSnap.id, ...srSnap.data() });
        } else {
            setError("Related service request not found.");
        }

      } else {
        setError("Dispute not found.");
      }
      setLoading(false);
    }, (err) => {
      console.error("Error fetching dispute:", err);
      setError("Failed to load dispute details.");
      setLoading(false);
    });

    const messagesQuery = query(collection(db, "disputes", disputeId, "messages"), orderBy("timestamp", "asc"));
    const unsubscribeMessages = onSnapshot(messagesQuery, (snapshot) => {
        setMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    return () => {
      unsubscribeDispute();
      unsubscribeMessages();
    };
  }, [disputeId, currentUser.uid, currentUser.role, db]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessageText.trim()) return;

    const messagesColRef = collection(db, "disputes", disputeId, "messages");
    try {
        await addDoc(messagesColRef, {
            senderId: currentUser.uid,
            senderName: currentUser.name,
            text: newMessageText.trim(),
            timestamp: serverTimestamp()
        });
        setNewMessageText('');
    } catch (err) {
        console.error("Error sending message:", err);
        setError("Failed to send message.");
    }
  };

  const handleDisputeAction = async (newStatus, resolution) => {
    setActionSubmitting(true);
    const batch = writeBatch(db);
    const disputeDocRef = doc(db, "disputes", disputeId);

    batch.update(disputeDocRef, {
        status: newStatus,
        resolvedAt: serverTimestamp(),
        resolution: resolution || null
    });
    
    // Notify customer
    const customerNotifRef = doc(collection(db, "notifications"));
    batch.set(customerNotifRef, {
        userId: dispute.customerId,
        message: `Your dispute for request #${dispute.serviceRequestId.substring(0,8)} has been updated to: ${newStatus.replace(/_/g, ' ')}.`,
        link: `/app/dispute/${disputeId}`,
        isRead: false,
        timestamp: serverTimestamp()
    });

    // Notify merchant
    const merchantNotifRef = doc(collection(db, "notifications"));
     batch.set(merchantNotifRef, {
        userId: dispute.merchantId,
        message: `The dispute for request #${dispute.serviceRequestId.substring(0,8)} has been updated to: ${newStatus.replace(/_/g, ' ')}.`,
        link: `/app/dispute/${disputeId}`,
        isRead: false,
        timestamp: serverTimestamp()
    });

    try {
        await batch.commit();
    } catch (err) {
        console.error("Error updating dispute:", err);
        setError("Failed to update dispute status.");
    } finally {
        setActionSubmitting(false);
    }
  };


  if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '80vh' }}><div className="spinner-border text-primary" /></div>;
  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!dispute) return <div className="alert alert-warning">Dispute data not available.</div>;

  const isParty = currentUser.uid === dispute.customerId || currentUser.uid === dispute.merchantId;
  const isAdmin = currentUser.role === 'admin';
  const getStatusBadge = (status) => {
    let badgeClass = 'secondary';
    if (status === 'open') badgeClass = 'warning';
    else if (status === 'escalated_to_admin') badgeClass = 'danger';
    else if (status?.includes('resolved')) badgeClass = 'success';
    return <span className={`badge bg-${badgeClass} fs-6`}>{status.replace(/_/g, ' ')}</span>;
  }

  return (
    <div className="card">
        <div className="card-header">
            <div className="d-flex justify-content-between align-items-center">
                <h4 className="mb-0">Dispute Resolution Center</h4>
                {getStatusBadge(dispute.status)}
            </div>
            <p className="mb-0 text-muted">Regarding Service Request: <a href="#" onClick={(e) => { e.preventDefault(); navigate(`/app/service-request-details/${dispute.serviceRequestId}`)}}>{dispute.serviceRequestId}</a></p>
        </div>
        <div className="card-body">
            <div className="row">
                <div className="col-md-4 border-end">
                    <h5>Dispute Details</h5>
                    <p><strong>Customer:</strong> {dispute.customerName}</p>
                    <p><strong>Merchant:</strong> {dispute.merchantName}</p>
                    <p><strong>Opened On:</strong> {dispute.createdAt?.toDate().toLocaleString()}</p>
                    <hr />
                    <h6>Initial Complaint:</h6>
                    <p className="fst-italic bg-light p-2 rounded">"{dispute.reason}"</p>
                    <hr />
                    <h5>Actions</h5>
                    {isParty && dispute.status === 'open' && (
                        <button className="btn btn-danger w-100" onClick={() => handleDisputeAction('escalated_to_admin', 'Escalated by user')} disabled={actionSubmitting}>
                           <i className="bi bi-shield-exclamation me-2"></i> Escalate to Admin
                        </button>
                    )}
                    {isAdmin && dispute.status === 'escalated_to_admin' && (
                        <div className="d-grid gap-2">
                            <button className="btn btn-success" onClick={() => handleDisputeAction('resolved_by_admin', 'Ruled in favor of customer')} disabled={actionSubmitting}>Rule in Favor of Customer</button>
                            <button className="btn btn-warning" onClick={() => handleDisputeAction('resolved_by_admin', 'Ruled in favor of merchant')} disabled={actionSubmitting}>Rule in Favor of Merchant</button>
                            <button className="btn btn-secondary" onClick={() => handleDisputeAction('resolved_by_admin', 'Dismissed')} disabled={actionSubmitting}>Dismiss Dispute</button>
                        </div>
                    )}
                    {dispute.status.startsWith('resolved') && (
                        <div className="alert alert-success">
                            <p className="mb-1"><strong>Resolved!</strong></p>
                            <p className="mb-0">This dispute was resolved on {dispute.resolvedAt?.toDate().toLocaleString()}.</p>
                            {dispute.resolution && <p className="mb-0"><small>Resolution: {dispute.resolution}</small></p>}
                        </div>
                    )}
                </div>
                <div className="col-md-8 d-flex flex-column" style={{maxHeight: 'calc(100vh - 250px)'}}>
                    <h5 className="mb-3">Conversation</h5>
                    <div className="flex-grow-1 p-3 mb-3 bg-light rounded" style={{ overflowY: 'auto' }}>
                        {messages.length === 0 && <p className="text-center text-muted">No messages yet.</p>}
                        {messages.map(msg => (
                            <div key={msg.id} className={`mb-3 d-flex flex-column ${msg.senderId === currentUser.uid ? 'align-items-end' : 'align-items-start'}`}>
                                <div className={`p-2 px-3 rounded shadow-sm ${msg.senderId === currentUser.uid ? 'bg-primary text-white' : 'bg-body-secondary'}`} style={{maxWidth: '80%'}}>
                                    <p className="mb-0" style={{whiteSpace: 'pre-wrap', wordBreak: 'break-word'}}>{msg.text}</p>
                                </div>
                                <small className={`mt-1 text-muted`}>
                                    <strong>{msg.senderName}</strong> at {msg.timestamp?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </small>
                            </div>
                        ))}
                        <div ref={messagesEndRef} />
                    </div>
                    {!dispute.status.startsWith('resolved') && (
                        <form onSubmit={handleSendMessage} className="d-flex">
                            <input
                                type="text"
                                className="form-control me-2"
                                value={newMessageText}
                                onChange={(e) => setNewMessageText(e.target.value)}
                                placeholder="Type a message..."
                            />
                            <button type="submit" className="btn btn-primary">
                                <i className="bi bi-send-fill"></i>
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    </div>
  )
}

export default DisputeResolutionCenter;