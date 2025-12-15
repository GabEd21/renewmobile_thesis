import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import TransactionTimeline from '../components/TransactionTimeline';
import { getTransactionTimeliness } from '../utils/timeliness';

const TABS = {
  PROCESSING: 'Processing',
  FULFILLMENT: 'Fulfillment',
  HISTORY: 'History',
};

const processingStatuses = [
  'pending_merchant_review',
  'quote_provided',
  'pending_customer_review',
  'pending_payment',
  'payment_proof_uploaded_by_customer'
];
const fulfillmentStatuses = [
  'payment_verified_by_merchant',
  'quote_accepted_by_customer',
  'customer_accepted_merchant_offer',
  'in_progress_by_merchant',
  'completed_by_merchant',
  'logistics_arranged_by_customer',
  'device_shipped_by_customer',
  'device_verified_by_merchant',
  'payment_proof_uploaded_by_merchant',
  'ready_for_pickup',
  'shipped',
  'received_by_customer'
];
const historyStatuses = [
  'completed',
  'rejected_by_merchant',
  'customer_rejected_merchant_offer',
  'merchant_rejected_counter_offer',
  'cancelled'
];

function CustomerOrdersDashboard({ currentUser }) {
  const navigate = useNavigate();
  const [serviceRequests, setServiceRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState(TABS.PROCESSING);

  useEffect(() => {
    if (!currentUser?.uid) return;

    setLoading(true);
    setError('');

    const requestsQuery = query(
      collection(db, "serviceRequests"),
      where("customerId", "==", currentUser.uid),
      orderBy("updatedAt", "desc")
    );

    const unsubscribe = onSnapshot(requestsQuery, (snapshot) => {
      const fetchedRequests = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setServiceRequests(fetchedRequests);
      setLoading(false);
    }, (err) => {
      console.error("Error fetching service requests:", err);
      setError("Failed to load your service requests.");
      setLoading(false);
    });

    return () => unsubscribe();
  }, [currentUser?.uid]);

  const handleChatWithMerchant = (request) => {
    if (request.merchantId) {
      const chatContextValue = {
        targetUserId: request.merchantId,
        initialMessageText: `Regarding my service request for ${request.deviceBrand} ${request.deviceModel} (ID: ${request.id.substring(0,8)}...).`,
        initialReferencedItem: {
          type: 'serviceRequest',
          itemId: request.id,
          itemName: `Service Request: ${request.requestType.replace(/_/g, ' ')} for ${request.deviceBrand} ${request.deviceModel}`,
          imageUrl: request.imageUrls?.[0] || null,
          price: (typeof request.quoteAmount === 'number' ? request.quoteAmount : (typeof request.askingPrice === 'number' ? request.askingPrice : null)),
          requesterId: currentUser.uid,
          requesterName: currentUser.name,
          merchantId: request.merchantId,
          merchantName: request.merchantName
        }
      };
      navigate('/app/chat', { state: chatContextValue });
    }
  };

  const getStatusBadge = (status) => {
    let badgeClass = 'secondary';
    if (status?.includes('pending') || status?.includes('review')) badgeClass = 'warning';
    else if (status?.includes('accepted') || status?.includes('verified') || status?.includes('shipped') || status === 'on_hold') badgeClass = 'primary';
    else if (status?.includes('completed') || status === 'sold' || status === 'available') badgeClass = 'success';
    else if (status?.includes('rejected') || status?.includes('cancelled')) badgeClass = 'danger';
    return <span className={`badge bg-${badgeClass} text-capitalize`}>{status?.replace(/_/g, ' ')}</span>;
  };

  const getFilteredRequests = () => {
    switch (activeTab) {
      case TABS.PROCESSING:
        return serviceRequests.filter(r => processingStatuses.includes(r.status));
      case TABS.FULFILLMENT:
        return serviceRequests.filter(r => fulfillmentStatuses.includes(r.status));
      case TABS.HISTORY:
        return serviceRequests.filter(r => historyStatuses.includes(r.status));
      default:
        return [];
    }
  };
  
  const filteredRequests = getFilteredRequests();

  if (loading) {
    return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading orders...</span></div></div>;
  }

  if (error) {
    return <div className="alert alert-danger">{error}</div>;
  }

  return (
    <div className="card shadow-sm">
      <div className="card-header">
        <h4 className="mb-0">My Orders & Requests</h4>
      </div>
      <div className="card-body">
        <ul className="nav nav-pills mb-3" id="pills-tab" role="tablist">
          {Object.values(TABS).map(tabName => (
            <li className="nav-item" role="presentation" key={tabName}>
              <button
                className={`nav-link ${activeTab === tabName ? 'active' : ''}`}
                onClick={() => setActiveTab(tabName)}
                type="button"
              >
                {tabName}
              </button>
            </li>
          ))}
        </ul>

        {filteredRequests.length === 0 ? (
          <div className="text-center p-5">
            <i className="bi bi-inbox fs-1 text-muted"></i>
            <h5 className="mt-3">No Requests Found</h5>
            <p className="text-muted">There are no requests in the "{activeTab}" category.</p>
          </div>
        ) : (
          <div className="d-flex flex-column gap-3">
            {filteredRequests.map(req => {
              const timeliness = getTransactionTimeliness(req);
              return (
              <div className="card" key={req.id}>
                <div className="card-header d-flex justify-content-between align-items-center flex-wrap">
                   <h5 className="mb-0 me-3 text-capitalize">{req.requestType.replace(/_/g, ' ')}</h5>
                   <div>
                    {getStatusBadge(req.status)}
                    {timeliness.isWarning && <span className="badge bg-warning text-dark ms-1">{timeliness.message}</span>}
                    {timeliness.isOverdue && <span className="badge bg-danger ms-1">{timeliness.message}</span>}
                   </div>
                </div>
                <div className="card-body">
                    <div className="row mb-3">
                        <div className="col-md-8">
                            <p className="mb-1"><strong>Device:</strong> {req.deviceBrand} {req.deviceModel}</p>
                            <p className="mb-1"><strong>Merchant:</strong> {req.merchantName || 'N/A'}</p>
                            <p className="mb-1"><strong>Last Updated:</strong> {req.updatedAt?.toDate().toLocaleString()}</p>
                        </div>
                        <div className="col-md-4 text-md-end">
                            <p className="mb-1">
                                <strong>Value (PHP): </strong>
                                {req.requestType === 'b2c_purchase_request'
                                    ? (req.totalAmount ? `${req.totalAmount.toLocaleString()}` : 'N/A')
                                    : (req.quoteAmount ? `${req.quoteAmount.toLocaleString()}` : (req.merchantOfferAmount ? `${req.merchantOfferAmount.toLocaleString()}` : 'N/A'))
                                }
                            </p>
                        </div>
                    </div>
                    
                    <TransactionTimeline status={req.status} requestType={req.requestType} />

                    <div className="d-flex justify-content-end gap-2">
                        <button
                          className="btn btn-primary"
                          onClick={() => navigate(`/app/service-request-details/${req.id}`)}
                        >
                          <i className="bi bi-eye-fill me-1"></i> View Details
                        </button>
                        <button
                          className="btn btn-info"
                          onClick={() => handleChatWithMerchant(req)}
                          disabled={!req.merchantId}
                          title="Chat with Merchant"
                        >
                          <i className="bi bi-chat-dots-fill me-1"></i> Chat
                        </button>
                    </div>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default CustomerOrdersDashboard;