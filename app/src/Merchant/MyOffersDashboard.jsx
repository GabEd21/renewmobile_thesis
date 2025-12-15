import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy, doc, updateDoc, serverTimestamp, addDoc, getDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import SearchFilter from '../components/SearchFilter';
import { getTransactionTimeliness } from '../utils/timeliness';

function MyOffersDashboard({ currentUser }) {
  const navigate = useNavigate();
  const [allItems, setAllItems] = useState([]);
  const [filteredItems, setFilteredItems] = useState([]);
  const [filters, setFilters] = useState({ keyword: '', type: '', status: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [selectedRequestForQuote, setSelectedRequestForQuote] = useState(null);
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteDetails, setQuoteDetails] = useState('');
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);

  useEffect(() => {
    if (!currentUser?.uid) return;

    setLoading(true);
    setError('');

    const serviceRequestsQuery = query(
      collection(db, "serviceRequests"),
      where("merchantId", "==", currentUser.uid),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(serviceRequestsQuery, (snapshot) => {
      const fetchedItems = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setAllItems(fetchedItems);
      setLoading(false);
    }, (err) => {
      console.error("Error fetching items:", err);
      setError("Failed to load your offers and requests.");
      setLoading(false);
    });

    return () => unsubscribe();
  }, [currentUser?.uid]);

  const getItemType = (requestType) => {
    if (requestType === 'merchant_device_purchase_offer') return 'sent_offer';
    if (['fix_with_parts', 'fix_no_parts', 'sell_broken_phone'].includes(requestType)) return 'service_request';
    if (requestType === 'b2c_purchase_request') return 'customer_order';
    return '';
  };

  useEffect(() => {
    let result = allItems;
    if (filters.keyword) {
      const k = filters.keyword.toLowerCase();
      result = result.filter(item =>
        item.customerName?.toLowerCase().includes(k) ||
        item.deviceBrand?.toLowerCase().includes(k) ||
        item.deviceModel?.toLowerCase().includes(k)
      );
    }
    if (filters.type) {
      result = result.filter(item => getItemType(item.requestType) === filters.type);
    }
    if (filters.status) {
      result = result.filter(item => item.status === filters.status);
    }
    setFilteredItems(result);
  }, [allItems, filters]);

  const openQuoteModal = (request) => {
    setSelectedRequestForQuote(request);
    setQuoteAmount(request.quoteAmount || '');
    setQuoteDetails(request.quoteDetails || '');
    setQuoteModalOpen(true);
    setActionError('');
    setActionSuccess('');
  };

  const handleProvideQuote = async (e) => {
    e.preventDefault();
    if (!selectedRequestForQuote || !quoteAmount || parseFloat(quoteAmount) < 0) {
      setActionError("Please enter a valid quote amount (0 or more).");
      return;
    }
    setQuoteSubmitting(true);
    setActionError('');
    setActionSuccess('');

    const requestDocRef = doc(db, "serviceRequests", selectedRequestForQuote.id);
    const batch = writeBatch(db);

    try {
        batch.update(requestDocRef, {
            quoteAmount: parseFloat(quoteAmount),
            quoteDetails: quoteDetails,
            status: 'quote_provided',
            updatedAt: serverTimestamp()
        });

        const logColRef = collection(requestDocRef, "activityLogs");
        batch.set(doc(logColRef), {
            timestamp: serverTimestamp(),
            message: `Provided quote of PHP ${parseFloat(quoteAmount).toLocaleString()}. Details: ${quoteDetails || 'N/A'}.`,
            user: { name: currentUser.name, uid: currentUser.uid }
        });

        const notifColRef = collection(db, "notifications");
        batch.set(doc(notifColRef), {
            userId: selectedRequestForQuote.customerId,
            message: `${currentUser.name} provided a quote of PHP ${parseFloat(quoteAmount).toLocaleString()} for your request regarding ${selectedRequestForQuote.deviceBrand} ${selectedRequestForQuote.deviceModel}.`,
            link: `/app/service-request-details/${selectedRequestForQuote.id}`,
            isRead: false,
            timestamp: serverTimestamp()
        });

        await batch.commit();

        setActionSuccess("Quote provided successfully to customer.");
        setTimeout(() => setActionSuccess(''), 3000);
        setQuoteModalOpen(false);
        setSelectedRequestForQuote(null);
    } catch (err) {
        console.error("Error providing quote:", err);
        setActionError(`Failed to provide quote: ${err.message}`);
    } finally {
        setQuoteSubmitting(false);
    }
  };
  
  const handleRejectRequest = async (item) => {
    if (!window.confirm("Are you sure you want to reject this request? This action cannot be undone.")) {
      return;
    }
    setActionError('');
    setActionSuccess('');
    const requestId = item.id;
    const requestDocRef = doc(db, "serviceRequests", requestId);

    try {
      const batch = writeBatch(db);
      
      batch.update(requestDocRef, {
        status: 'rejected_by_merchant',
        updatedAt: serverTimestamp()
      });

      const logColRef = collection(requestDocRef, "activityLogs");
      batch.set(doc(logColRef), {
          timestamp: serverTimestamp(),
          message: `Request rejected by merchant.`,
          user: { name: currentUser.name, uid: currentUser.uid }
      });
      
      const notifColRef = collection(db, "notifications");
      batch.set(doc(notifColRef), {
          userId: item.customerId,
          message: `Your service request for ${item.deviceBrand} ${item.deviceModel} was rejected by ${currentUser.name}.`,
          link: `/app/service-request-details/${requestId}`,
          isRead: false,
          timestamp: serverTimestamp()
      });

      await batch.commit();
      setActionSuccess('Request has been rejected.');
      setTimeout(() => setActionSuccess(''), 3000);
    } catch (err) {
      console.error(`Error rejecting request:`, err);
      setActionError(`Failed to reject request: ${err.message}`);
    }
  };


  const handleStartChatClick = (item) => {
    const targetUserId = item.customerId;
    if (!targetUserId) {
        setActionError("Could not initiate chat. User details are missing.");
        return;
    }
    let text = `Regarding your request for ${item.deviceBrand} ${item.deviceModel}.`;
    if (item.requestType === 'merchant_device_purchase_offer') {
        text = `Regarding your listing for ${item.deviceBrand} ${item.deviceModel} and my offer.`;
    }
    const chatContextValue = {
        targetUserId: targetUserId,
        initialMessageText: text,
        initialReferencedItem: {
            type: 'serviceRequest',
            itemId: item.id,
            itemName: `Request for ${item.deviceBrand} ${item.deviceModel}`,
            imageUrl: item.imageUrls?.[0] || null,
            price: item.merchantOfferAmount || item.quoteAmount || item.totalAmount,
        }
    };
    navigate('/app/chat', { state: chatContextValue });
  };

  const getStatusBadge = (status) => {
    let badgeClass = 'secondary';
    if (['pending_customer_review', 'pending_merchant_review', 'pending_payment_verification'].includes(status)) badgeClass = 'warning text-dark';
    else if (['completed', 'payment_verified'].includes(status)) badgeClass = 'success';
    else if (['quote_provided', 'payment_proof_uploaded_by_customer', 'shipped'].includes(status)) badgeClass = 'info text-dark';
    else if (['quote_accepted_by_customer', 'customer_accepted_merchant_offer', 'in_progress_by_merchant', 'device_verified_by_merchant'].includes(status)) badgeClass = 'primary';
    else if (status?.includes('rejected') || status?.includes('cancelled')) badgeClass = 'danger';
    return <span className={`badge bg-${badgeClass}`}>{status.replace(/_/g, ' ')}</span>;
  };

  const filterFields = [ /* ... same as before ... */ ];

  const getItemTypeString = (requestType) => { /* ... same as before ... */ };
  const getValue = (item) => { /* ... same as before ... */ };

  const renderActions = (item) => {
    const type = getItemType(item.requestType);
    const actions = [];
    
    actions.push(<button key="chat" className="btn btn-sm btn-outline-info w-100" onClick={() => handleStartChatClick(item)} disabled={!item.customerId}><i className="bi bi-chat-dots-fill me-1"></i>Chat</button>);
    actions.unshift(<button key="details" className="btn btn-sm btn-primary w-100" onClick={() => navigate(`/app/service-request-details/${item.id}`)}><i className="bi bi-eye-fill me-1"></i>View Details</button>);
    
    if (type === 'service_request' && item.status === 'pending_merchant_review') {
        actions.unshift(<button key="quote" className="btn btn-sm btn-info w-100" onClick={() => openQuoteModal(item)}><i className="bi bi-pencil-square me-1"></i>Provide Quote</button>);
        actions.unshift(<button key="reject" className="btn btn-sm btn-outline-danger w-100" onClick={() => handleRejectRequest(item)}><i className="bi bi-x-circle-fill me-1"></i>Reject</button>);
    }

    return <div className="d-flex flex-column gap-1">{actions}</div>;
  };

  if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading data...</span></div></div>;
  if (error) return <div className="alert alert-danger">{error}</div>;

  return (
    <div className="card">
      <div className="card-header">
        <h4><i className="bi bi-inbox me-2"></i>My Offers & Requests</h4>
      </div>
      <div className="card-body">
        {actionError && <div className="alert alert-danger mt-2">{actionError}</div>}
        {actionSuccess && <div className="alert alert-success mt-2">{actionSuccess}</div>}
        
        <SearchFilter fields={filterFields} onFilterChange={setFilters} initialFilters={filters} />

        {filteredItems.length === 0 ? (
          <div className="text-center p-5">
            <i className="bi bi-journal-check fs-1 text-muted"></i>
            <h5 className="mt-3">All Clear!</h5>
            <p className="text-muted">{allItems.length > 0 ? "No items match your current filters." : "You have no offers or requests yet."}</p>
          </div>
        ) : (
          <div className="table-responsive mt-3">
            <table className="table table-hover table-sm align-middle">
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Customer/Seller</th>
                  <th scope="col">Device</th>
                  <th scope="col">Date</th>
                  <th scope="col">Value</th>
                  <th scope="col">Status</th>
                  <th scope="col" style={{width: '150px'}}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map(item => {
                  const timeliness = getTransactionTimeliness(item);
                  return (
                  <tr key={item.id}>
                    <td><small>{getItemTypeString(item.requestType)}</small></td>
                    <td>{item.customerName || 'N/A'}</td>
                    <td>
                      <div className="d-flex align-items-center">
                        <img src={item.imageUrls?.[0] || 'https://via.placeholder.com/40'} alt="device" style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '4px', marginRight: '8px' }} />
                        <div>
                          <strong>{item.deviceBrand} {item.deviceModel}</strong>
                        </div>
                      </div>
                    </td>
                    <td><small>{item.createdAt?.toDate().toLocaleDateString()}</small></td>
                    <td><strong>{getValue(item)}</strong></td>
                    <td>
                      {getStatusBadge(item.status)}
                      {timeliness.isWarning && <span className="badge bg-warning text-dark ms-1 d-block mt-1">{timeliness.message}</span>}
                      {timeliness.isOverdue && <span className="badge bg-danger ms-1 d-block mt-1">{timeliness.message}</span>}
                    </td>
                    <td>{renderActions(item)}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {quoteModalOpen && selectedRequestForQuote && (
        <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <form onSubmit={handleProvideQuote}>
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Provide Quote</h5>
                  <button type="button" className="btn-close" onClick={() => setQuoteModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  {actionError && <div className="alert alert-danger">{actionError}</div>}
                  <div className="d-flex align-items-center mb-3 p-2 bg-light rounded">
                    <img src={selectedRequestForQuote.imageUrls?.[0] || 'https://via.placeholder.com/80'} alt="device" style={{width: '60px', height: '60px', objectFit: 'cover', borderRadius: '0.25rem'}} />
                    <div className="ms-3">
                      <h6 className="mb-0">{selectedRequestForQuote.deviceBrand} {selectedRequestForQuote.deviceModel}</h6>
                      <small className="text-muted">From: {selectedRequestForQuote.customerName}</small>
                    </div>
                  </div>
                  <div className="mb-3">
                    <label htmlFor="quoteAmount" className="form-label">Quote Amount (PHP)</label>
                    <input type="number" className="form-control" id="quoteAmount" value={quoteAmount} onChange={(e) => setQuoteAmount(e.target.value)} required min="0" step="0.01" />
                  </div>
                  <div className="mb-3">
                    <label htmlFor="quoteDetails" className="form-label">Quote Details / Notes (Optional)</label>
                    <textarea className="form-control" id="quoteDetails" rows="3" value={quoteDetails} onChange={(e) => setQuoteDetails(e.target.value)}></textarea>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setQuoteModalOpen(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={quoteSubmitting}>{quoteSubmitting ? 'Submitting...' : 'Submit Quote'}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {quoteModalOpen && <div className="modal-backdrop fade show"></div>}
    </div>
  );
}

// Re-add helper functions that were abridged in the thought process
const filterFields = [
    { name: 'keyword', label: 'Keyword', placeholder: 'Search by customer, device...' },
    {
      name: 'type',
      label: 'Type',
      type: 'select',
      options: [
        { value: 'sent_offer', label: 'My Sent Offers (C2B)' },
        { value: 'service_request', label: 'Incoming Service Requests' },
        { value: 'customer_order', label: 'Incoming Customer Orders (B2C)' },
      ]
    },
    {
        name: 'status',
        label: 'Status',
        type: 'select',
        options: [
            { value: 'pending_customer_review', label: 'Pending Customer Review' },
            { value: 'pending_merchant_review', label: 'Pending My Review' },
            { value: 'pending_payment_verification', label: 'Pending Payment Verification' },
            { value: 'quote_provided', label: 'Quote Provided' },
            { value: 'quote_accepted_by_customer', label: 'Quote Accepted' },
            { value: 'customer_accepted_merchant_offer', label: 'Offer Accepted' },
            { value: 'completed', label: 'Completed' },
        ]
    }
  ];

  const getItemTypeString = (requestType) => {
    if (requestType === 'merchant_device_purchase_offer') return 'Sent Offer (C2B)';
    if (requestType === 'sell_broken_phone') return 'Service: Sell Phone';
    if (requestType?.startsWith('fix_')) return 'Service: Fix Phone';
    if (requestType === 'b2c_purchase_request') return 'Customer Order (B2C)';
    return requestType?.replace(/_/g, ' ') || 'N/A';
  };

  const getValue = (item) => {
    const type = getItemType(item.requestType);
    if (type === 'sent_offer') {
        if (item.status === 'pending_merchant_review' && item.customerCounterOfferAmount != null) {
            return (
                <div className="text-end">
                    <small className="text-muted text-decoration-line-through d-block">PHP {item.merchantOfferAmount?.toLocaleString()}</small>
                    <strong className="text-warning">PHP {item.customerCounterOfferAmount.toLocaleString()}</strong>
                </div>
            )
        }
        return item.merchantOfferAmount ? `PHP ${item.merchantOfferAmount.toLocaleString()}` : 'N/A';
    }
    if (type === 'service_request') {
        return item.quoteAmount != null ? `PHP ${item.quoteAmount.toLocaleString()}` : 'Awaiting Quote';
    }
    if (type === 'customer_order') {
        return item.totalAmount ? `PHP ${item.totalAmount.toLocaleString()}` : 'N/A';
    }
    return 'N/A';
  };

export default MyOffersDashboard;