import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { collection, addDoc, serverTimestamp, writeBatch, doc } from 'firebase/firestore';
import { db } from '../../firebaseConfig';

function FixPhoneForm({ currentUser }) {
  const navigate = useNavigate();
  const location = useLocation();
  const merchantContext = location.state?.merchantContext;

  const [deviceBrand, setDeviceBrand] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [needsPartsReplacement, setNeedsPartsReplacement] = useState(false);
  const [partToBeReplaced, setPartToBeReplaced] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!deviceBrand || !deviceModel || !problemDescription) {
      setError("Device brand, model, and problem description are required.");
      return;
    }
    if (!merchantContext || !merchantContext.merchantId) {
      setError("Merchant information is missing. Cannot submit request. Please go back and select a merchant.");
      return;
    }

    setLoading(true);

    const requestType = needsPartsReplacement ? 'fix_with_parts' : 'fix_no_parts';
    const partData = needsPartsReplacement ? partToBeReplaced : null;

    try {
      const batch = writeBatch(db);
      const serviceRequestsColRef = collection(db, "serviceRequests");
      const newRequestRef = doc(serviceRequestsColRef);
      
      batch.set(newRequestRef, {
        customerId: currentUser.uid,
        customerName: currentUser.name,
        customerEmail: currentUser.email,
        merchantId: merchantContext.merchantId,
        merchantName: merchantContext.merchantName,
        merchantEmail: merchantContext.merchantEmail,
        requestType: requestType,
        deviceBrand,
        deviceModel,
        problemDescription,
        partToBeReplaced: partData,
        status: 'pending_merchant_review',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const notificationRef = doc(collection(db, "notifications"));
      batch.set(notificationRef, {
          userId: merchantContext.merchantId,
          message: `${currentUser.name} sent you a 'Fix Phone' request for a ${deviceBrand} ${deviceModel}.`,
          link: `/app/service-request-details/${newRequestRef.id}`,
          isRead: false,
          timestamp: serverTimestamp()
      });

      const logColRef = collection(newRequestRef, "activityLogs");
      batch.set(doc(logColRef), {
        timestamp: serverTimestamp(),
        message: `Request for '${requestType.replace(/_/g, ' ')}' created by customer.`,
        user: { name: currentUser.name }
      });
      
      await batch.commit();

      setSuccess(`Service request sent to ${merchantContext.merchantName} successfully!`);
      
      setTimeout(() => {
        navigate('/app/customer-orders');
      }, 2000);

    } catch (err) {
      console.error("Error creating service request:", err);
      setError(`Failed to send request: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    navigate(-1);
  };

  if (!merchantContext) {
    return (
        <div className="alert alert-danger">
            Merchant information not found. Please <button onClick={() => navigate('/app/browse-merchants')} className="btn btn-link p-0">browse merchants</button> to start a request.
        </div>
    );
  }

  return (
    <div className="card border-0 shadow-sm">
      <div className="card-header bg-primary text-white">
        <h4 className="mb-0"><i className="bi bi-tools me-2"></i>Request Phone Fix</h4>
      </div>
      <div className="card-body p-4">
        <div className="mb-4">
          <h5 className="card-title">To: {merchantContext.merchantName}</h5>
          <p className="card-subtitle mb-2 text-muted">Please fill out the details of your device and the issue.</p>
        </div>
        {error && <div className="alert alert-danger">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}
        <form onSubmit={handleSubmit} noValidate>
          <h5 className="mb-3"><i className="bi bi-phone me-2"></i>1. Device Information</h5>
          <div className="row mb-3">
            <div className="col-md-6 mb-3">
              <label htmlFor="deviceBrand" className="form-label">Device Brand</label>
              <input type="text" className="form-control" id="deviceBrand" value={deviceBrand} onChange={(e) => setDeviceBrand(e.target.value)} required />
            </div>
            <div className="col-md-6 mb-3">
              <label htmlFor="deviceModel" className="form-label">Device Model</label>
              <input type="text" className="form-control" id="deviceModel" value={deviceModel} onChange={(e) => setDeviceModel(e.target.value)} required />
            </div>
          </div>

          <h5 className="mb-3"><i className="bi bi-exclamation-triangle me-2"></i>2. Problem Details</h5>
          <div className="mb-3">
            <label htmlFor="problemDescription" className="form-label">Problem Description</label>
            <textarea className="form-control" id="problemDescription" rows="3" value={problemDescription} onChange={(e) => setProblemDescription(e.target.value)} required></textarea>
            <div className="form-text">Describe the issue in as much detail as possible.</div>
          </div>
          
          <div className="mb-3">
            <label className="form-label d-block">Do you believe parts need to be replaced?</label>
            <div className="form-check form-check-inline">
              <input className="form-check-input" type="radio" name="needsPartsReplacement" id="needsPartsNo" value="no" checked={!needsPartsReplacement} onChange={() => setNeedsPartsReplacement(false)} />
              <label className="form-check-label" htmlFor="needsPartsNo">No / Not Sure</label>
            </div>
            <div className="form-check form-check-inline">
              <input className="form-check-input" type="radio" name="needsPartsReplacement" id="needsPartsYes" value="yes" checked={needsPartsReplacement} onChange={() => setNeedsPartsReplacement(true)} />
              <label className="form-check-label" htmlFor="needsPartsYes">Yes</label>
            </div>
          </div>

          {needsPartsReplacement && (
            <div className="mb-3">
              <label htmlFor="partToBeReplaced" className="form-label">Part to be Replaced (if known)</label>
              <input type="text" className="form-control" id="partToBeReplaced" value={partToBeReplaced} onChange={(e) => setPartToBeReplaced(e.target.value)} placeholder="e.g., Screen, Battery" />
            </div>
          )}
          
          <hr className="my-4"/>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={handleCancel} disabled={loading}>
              <i className="bi bi-x-lg me-1"></i> Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? <><span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>Sending...</> : <><i className="bi bi-send-fill me-1"></i> Send Request</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default FixPhoneForm;