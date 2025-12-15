import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { collection, addDoc, serverTimestamp, writeBatch, doc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../../firebaseConfig';

function SellBrokenPhoneForm({ currentUser }) {
  const navigate = useNavigate();
  const location = useLocation();
  const merchantContext = location.state?.merchantContext;

  const [deviceBrand, setDeviceBrand] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [conditionDescription, setConditionDescription] = useState('');
  const [askingPrice, setAskingPrice] = useState('');
  const [images, setImages] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleImageChange = (e) => {
    setError('');
    const files = Array.from(e.target.files);
    if (files.length > 3) {
      setError("You can upload a maximum of 3 images.");
      setImages([]);
      setImagePreviews([]);
      e.target.value = null;
      return;
    }
    setImages(files);

    const previews = files.map(file => URL.createObjectURL(file));
    setImagePreviews(previews);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!deviceBrand || !deviceModel || !conditionDescription) {
      setError("Device brand, model, and condition description are required.");
      return;
    }
     if (!merchantContext || !merchantContext.merchantId) {
      setError("Merchant information is missing. Cannot submit request. Please go back and select a merchant.");
      return;
    }

    setLoading(true);

    try {
      const imageUrls = [];
      if (images.length > 0) {
        const requestIdPlaceholder = `sr_${Date.now()}`;
        for (const image of images) {
          const imageName = `${currentUser.uid}_${requestIdPlaceholder}/${image.name}_${Date.now()}`;
          const storageRef = ref(storage, `serviceRequestImages/${imageName}`);
          const snapshot = await uploadBytes(storageRef, image);
          const downloadURL = await getDownloadURL(snapshot.ref);
          imageUrls.push(downloadURL);
        }
      }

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
        requestType: 'sell_broken_phone',
        deviceBrand,
        deviceModel,
        conditionDescription,
        askingPrice: askingPrice ? parseFloat(askingPrice) : null,
        imageUrls,
        status: 'pending_merchant_review',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      
      const notificationRef = doc(collection(db, "notifications"));
      batch.set(notificationRef, {
          userId: merchantContext.merchantId,
          message: `${currentUser.name} sent you a 'Sell Broken Phone' request for a ${deviceBrand} ${deviceModel}.`,
          link: `/app/service-request-details/${newRequestRef.id}`,
          isRead: false,
          timestamp: serverTimestamp()
      });

      const logColRef = collection(newRequestRef, "activityLogs");
      batch.set(doc(logColRef), {
        timestamp: serverTimestamp(),
        message: "Request to 'sell broken phone' created by customer.",
        user: { name: currentUser.name }
      });
      
      await batch.commit();

      setSuccess(`Request to sell broken phone sent to ${merchantContext.merchantName} successfully!`);
      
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
      <div className="card-header bg-success text-white">
        <h4 className="mb-0"><i className="bi bi-cash-coin me-2"></i>Sell Your Broken Phone</h4>
      </div>
      <div className="card-body p-4">
        <div className="mb-4">
          <h5 className="card-title">To: {merchantContext.merchantName}</h5>
          <p className="card-subtitle mb-2 text-muted">Provide details about the phone you want to sell.</p>
        </div>
        {error && <div className="alert alert-danger">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}
        <form onSubmit={handleSubmit} noValidate>
          <h5 className="mb-3"><i className="bi bi-phone me-2"></i>1. Device Details</h5>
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
          <div className="mb-3">
            <label htmlFor="conditionDescription" className="form-label">Condition Description</label>
            <textarea className="form-control" id="conditionDescription" rows="3" value={conditionDescription} onChange={(e) => setConditionDescription(e.target.value)} required></textarea>
            <div className="form-text">Describe the phone's condition, including any known issues.</div>
          </div>

          <h5 className="mb-3"><i className="bi bi-camera me-2"></i>2. Your Offer & Photos</h5>
          <div className="mb-3">
            <label htmlFor="askingPrice" className="form-label">Your Asking Price (PHP, optional)</label>
            <input type="number" className="form-control" id="askingPrice" value={askingPrice} onChange={(e) => setAskingPrice(e.target.value)} placeholder="e.g., 500" />
          </div>
          <div className="mb-3">
            <label htmlFor="images" className="form-label">Device Images (up to 3, optional)</label>
            <input type="file" className="form-control" id="images" multiple accept="image/*" onChange={handleImageChange} />
            {imagePreviews.length > 0 && (
              <div className="mt-2 d-flex gap-2">
                {imagePreviews.map((preview, index) => (
                  <img key={index} src={preview} alt="Preview" className="rounded" style={{ width: '100px', height: '100px', objectFit: 'cover' }} />
                ))}
              </div>
            )}
          </div>
          
          <hr className="my-4"/>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={handleCancel} disabled={loading}>
              <i className="bi bi-x-lg me-1"></i> Cancel
            </button>
            <button type="submit" className="btn btn-success" disabled={loading}>
              {loading ? <><span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>Sending...</> : <><i className="bi bi-send-check-fill me-1"></i> Send Offer</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default SellBrokenPhoneForm;