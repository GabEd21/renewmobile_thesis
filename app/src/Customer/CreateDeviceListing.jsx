import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebaseConfig'; // Assuming auth is not directly needed here for current user ID

function CreateDeviceListing({ currentUser }) {
  const navigate = useNavigate();
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [condition, setCondition] = useState('used_good'); // Default condition
  const [description, setDescription] = useState('');
  const [askingPrice, setAskingPrice] = useState('');
  const [images, setImages] = useState([]); // File objects
  const [imagePreviews, setImagePreviews] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleImageChange = (e) => {
    setError('');
    setSuccess('');
    const files = Array.from(e.target.files);
    if (files.length > 3) {
      setError("You can upload a maximum of 3 images.");
      setImages([]);
      setImagePreviews([]);
      e.target.value = null; // Clear the file input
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

    if (!brand || !model || !condition) {
      setError("Brand, model, and condition are required.");
      return;
    }
    if (images.length === 0) {
      setError("Please upload at least one image of the device.");
      return;
    }

    setLoading(true);

    try {
      const imageUrls = [];
      // Create a placeholder doc to get an ID for image paths (optional, or use user ID + timestamp for uniqueness)
      // For simplicity, we'll upload first then add doc. A more robust way might involve transactions or callable functions.
      
      const listingIdPlaceholder = `listing_${Date.now()}`; // Temporary or use for actual ID if simple

      for (const image of images) {
        const imageName = `${listingIdPlaceholder}/${image.name}_${Date.now()}`;
        const storageRef = ref(storage, `deviceListings/${currentUser.uid}/${imageName}`);
        const snapshot = await uploadBytes(storageRef, image);
        const downloadURL = await getDownloadURL(snapshot.ref);
        imageUrls.push(downloadURL);
      }

      const listingsColRef = collection(db, "deviceListings");
      await addDoc(listingsColRef, {
        sellerId: currentUser.uid,
        sellerName: currentUser.name,
        brand,
        model,
        condition,
        description,
        askingPrice: askingPrice ? parseFloat(askingPrice) : null,
        imageUrls,
        status: 'available', // Initial status
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setSuccess("Device listed successfully!");
      
      // Navigate to the user's listings page after successful creation
      // A slight delay might give the user time to read the success message, but navigating directly is also fine.
      setTimeout(() => navigate('/app/my-listings'), 1000);

    } catch (err) {
      console.error("Error creating listing:", err);
      setError(`Failed to list device: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card shadow-sm">
      <div className="card-header">
        <h4 className="mb-0">List a New Device</h4>
      </div>
      <div className="card-body p-4">
        {error && <div className="alert alert-danger">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}
        <form onSubmit={handleSubmit}>
          <div className="row">
            <div className="col-md-6 mb-3">
              <label htmlFor="brand" className="form-label">Brand</label>
              <input type="text" className="form-control" id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} required placeholder="e.g., Apple, Samsung" />
            </div>
            <div className="col-md-6 mb-3">
              <label htmlFor="model" className="form-label">Model</label>
              <input type="text" className="form-control" id="model" value={model} onChange={(e) => setModel(e.target.value)} required placeholder="e.g., iPhone 13, Galaxy S22" />
            </div>
          </div>
          <div className="mb-3">
            <label htmlFor="condition" className="form-label">Condition</label>
            <select className="form-select" id="condition" value={condition} onChange={(e) => setCondition(e.target.value)}>
              <option value="new">New</option>
              <option value="used_like_new">Used - Like New</option>
              <option value="used_good">Used - Good</option>
              <option value="used_fair">Used - Fair</option>
              <option value="for_parts">For Parts/Not Working</option>
            </select>
          </div>
          <div className="mb-3">
            <label htmlFor="description" className="form-label">Description</label>
            <textarea className="form-control" id="description" rows="3" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe any issues, features, or included accessories."></textarea>
          </div>
          <div className="mb-3">
            <label htmlFor="askingPrice" className="form-label">Asking Price (PHP)</label>
            <input type="number" className="form-control" id="askingPrice" value={askingPrice} onChange={(e) => setAskingPrice(e.target.value)} placeholder="e.g., 5000" />
            <div className="form-text">Leave blank if you want to receive open offers from merchants.</div>
          </div>
          <div className="mb-3">
            <label htmlFor="images" className="form-label"><i className="bi bi-camera-fill me-2"></i>Device Images (up to 3)</label>
            <input type="file" className="form-control" id="images" multiple accept="image/*" onChange={handleImageChange} />
            {imagePreviews.length > 0 && (
              <div className="mt-3 d-flex flex-wrap gap-2">
                {imagePreviews.map((preview, index) => (
                  <img key={index} src={preview} alt="Preview" className="img-thumbnail" style={{ width: '100px', height: '100px', objectFit: 'cover' }} />
                ))}
              </div>
            )}
          </div>
          <hr className="my-4" />
          <div className="d-grid">
            <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
              {loading ? 'Submitting...' : <><i className="bi bi-cloud-arrow-up-fill me-2"></i>List Device</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CreateDeviceListing;