import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig';

function ViewCustomerProfile({ currentUser }) {
  const { customerId } = useParams();
  const navigate = useNavigate();

  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!customerId) {
      setError("Customer ID is missing.");
      setLoading(false);
      return;
    }

    setLoading(true);
    const customerDocRef = doc(db, "users", customerId);

    getDoc(customerDocRef).then(docSnap => {
      if (docSnap.exists() && docSnap.data().role === 'customer') {
        setCustomer({ id: docSnap.id, ...docSnap.data() });
      } else {
        setError("Customer not found or user is not a customer.");
      }
      setLoading(false);
    }).catch(err => {
      console.error("Error fetching customer profile:", err);
      setError("Failed to load customer profile.");
      setLoading(false);
    });
  }, [customerId]);
  
  const handleStartChatClick = () => {
    if (!customer) return;
    const chatContextValue = {
      targetUserId: customer.id,
      initialMessageText: `Hello ${customer.name}.`,
      initialReferencedItem: null
    };
    navigate('/app/chat', { state: chatContextValue });
  };

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}>
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading profile...</span>
        </div>
      </div>
    );
  }
  
  if (error) {
    return <div className="alert alert-danger">{error}</div>;
  }
  
  if (!customer) {
    return <div className="alert alert-warning">Customer data not available.</div>;
  }

  return (
    <div>
      <button onClick={() => navigate(-1)} className="btn btn-outline-secondary mb-3">
        <i className="bi bi-arrow-left me-1"></i> Back
      </button>
      <div className="card">
        <div className="card-header">
          <h4>Customer Profile</h4>
        </div>
        <div className="card-body">
          <div className="text-center">
            <i className="bi bi-person-circle display-1 text-secondary"></i>
            <h4 className="my-3">{customer.name}</h4>
            <p className="text-muted mb-1">{customer.email}</p>
            <p className="text-muted mb-3">Joined: {customer.createdAt?.seconds ? new Date(customer.createdAt.seconds * 1000).toLocaleDateString() : 'N/A'}</p>
            <button className="btn btn-info" onClick={handleStartChatClick}>
                <i className="bi bi-chat-dots-fill me-1"></i> Chat with Customer
            </button>
          </div>
          <hr />
          <div className="card mt-4">
            <div className="card-header">
              <h5 className="mb-0"><i className="bi bi-graph-up me-2"></i>Performance Metrics</h5>
            </div>
            <div className="card-body">
              <p><strong>Successful Transaction Rate:</strong> {customer.successfulTransactionRate != null ? `${customer.successfulTransactionRate.toFixed(1)}%` : 'N/A'}</p>
              <p className="mb-0"><strong>Dispute Rate:</strong> {customer.disputeRate != null ? `${customer.disputeRate.toFixed(1)}%` : 'N/A'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ViewCustomerProfile;