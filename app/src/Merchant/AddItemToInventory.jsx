import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, serverTimestamp, addDoc, writeBatch, doc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebaseConfig';

const partTypes = ['Screen', 'Battery', 'Camera', 'Motherboard', 'Charging Port', 'Housing', 'Buttons', 'Other'];
const partConditions = ['Excellent', 'Good', 'Fair', 'Poor', 'For Parts/Not Working'];

function AddItemToInventory({ currentUser }) {
  const navigate = useNavigate();

  const [category, setCategory] = useState('full_device'); // 'full_device', 'single_part', 'for_recycling'
  const [formData, setFormData] = useState({});
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const resetForm = () => {
    setFormData({});
    setImageFile(null);
    setImagePreview('');
    if (document.getElementById('itemImage')) {
      document.getElementById('itemImage').value = null;
    }
  };

  const handleCategoryChange = (e) => {
    setCategory(e.target.value);
    resetForm();
    setError('');
    setSuccess('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    setSuccess('');

    try {
      let imageUrl = '';
      if (imageFile) {
        const storageRef = ref(storage, `manualInventory/${currentUser.uid}/${Date.now()}_${imageFile.name}`);
        const snapshot = await uploadBytes(storageRef, imageFile);
        imageUrl = await getDownloadURL(snapshot.ref);
      }

      const batch = writeBatch(db);
      const logRef = doc(collection(db, "inventoryActivityLogs"));
      let successMessage = '';
      let redirectTab = 'devices';

      switch (category) {
        case 'full_device':
          if (!formData.deviceBrand || !formData.deviceModel) {
            throw new Error("Device Brand and Model are required.");
          }
          const newDeviceRef = doc(collection(db, "inventory"));
          batch.set(newDeviceRef, {
            merchantId: currentUser.uid,
            merchantName: currentUser.name,
            deviceBrand: formData.deviceBrand || '',
            deviceModel: formData.deviceModel || '',
            conditionDescription: formData.conditionDescription || 'N/A',
            purchasePrice: parseFloat(formData.purchasePrice) || 0,
            imageUrls: imageUrl ? [imageUrl] : [],
            purchaseDate: serverTimestamp(),
            updatedAt: serverTimestamp(),
            status: 'in_stock',
            processingPhase: 'triage',
            notes: `Manually added by merchant. ${formData.notes || ''}`.trim()
          });
          batch.set(logRef, {
            itemId: newDeviceRef.id, itemType: 'device', merchantId: currentUser.uid, merchantName: currentUser.name,
            message: `Manually added device: ${formData.deviceBrand} ${formData.deviceModel}.`,
            timestamp: serverTimestamp()
          });
          successMessage = 'Full device added to inventory successfully!';
          redirectTab = 'devices';
          break;

        case 'single_part':
          if (!formData.partType) {
            throw new Error("Part Type is required.");
          }
          const newPartRef = doc(collection(db, "harvestedParts"));
          batch.set(newPartRef, {
            merchantId: currentUser.uid,
            partType: formData.partType || 'Other',
            condition: formData.condition || 'Good',
            originalDeviceModel: formData.originalDeviceModel || 'Manual Entry',
            notes: formData.notes || null,
            imageUrl: imageUrl,
            harvestedAt: serverTimestamp(),
            status: 'in_stock'
          });
          batch.set(logRef, {
            itemId: newPartRef.id, itemType: 'part', merchantId: currentUser.uid, merchantName: currentUser.name,
            message: `Manually added part: ${formData.partType} for ${formData.originalDeviceModel || 'unknown device'}.`,
            timestamp: serverTimestamp()
          });
          successMessage = 'Part added to inventory successfully!';
          redirectTab = 'parts';
          break;

        case 'for_recycling':
          if (!formData.description || !formData.weight || parseFloat(formData.weight) <= 0) {
            throw new Error("A description and a valid, positive weight are required for recycling.");
          }
          const newRecycledItemRef = doc(collection(db, "recyclingBin"));
          batch.set(newRecycledItemRef, {
            merchantId: currentUser.uid,
            description: formData.description,
            weight: parseFloat(formData.weight),
            notes: formData.notes || null,
            imageUrl: imageUrl,
            discardedAt: serverTimestamp(),
            source: 'manual_add',
            status: 'available'
          });
          batch.set(logRef, {
            itemId: newRecycledItemRef.id, itemType: 'recycled', merchantId: currentUser.uid, merchantName: currentUser.name,
            message: `Manually added item for recycling: ${formData.description}. Weight: ${formData.weight}g.`,
            timestamp: serverTimestamp()
          });
          successMessage = 'Item sent directly to recycling bin!';
          redirectTab = 'recycled';
          break;

        default:
          throw new Error("Invalid item category selected.");
      }

      await batch.commit();
      setSuccess(`${successMessage} Redirecting...`);
      setTimeout(() => {
        navigate('/app/inventory', { state: { activeTab: redirectTab } });
      }, 2500);

    } catch (err) {
      console.error("Error adding item:", err);
      setError(`Failed to add item: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderFormFields = () => {
    switch (category) {
      case 'full_device':
        return (
          <>
            <div className="mb-3"><label className="form-label">Device Brand</label><input type="text" className="form-control" name="deviceBrand" value={formData.deviceBrand || ''} onChange={handleInputChange} required /></div>
            <div className="mb-3"><label className="form-label">Device Model</label><input type="text" className="form-control" name="deviceModel" value={formData.deviceModel || ''} onChange={handleInputChange} required /></div>
            <div className="mb-3"><label className="form-label">Condition Description</label><textarea className="form-control" name="conditionDescription" value={formData.conditionDescription || ''} onChange={handleInputChange}></textarea></div>
            <div className="mb-3"><label className="form-label">Purchase Price (PHP)</label><input type="number" className="form-control" name="purchasePrice" value={formData.purchasePrice || ''} onChange={handleInputChange} /></div>
            <div className="mb-3"><label className="form-label">Notes</label><textarea className="form-control" name="notes" value={formData.notes || ''} onChange={handleInputChange}></textarea></div>
            <div className="mb-3"><label className="form-label">Image</label><input id="itemImage" type="file" className="form-control" accept="image/*" onChange={handleImageChange} /></div>
          </>
        );
      case 'single_part':
        return (
          <>
            <div className="mb-3"><label className="form-label">Part Type</label><select className="form-select" name="partType" value={formData.partType || ''} onChange={handleInputChange} required><option value="" disabled>Select type...</option>{partTypes.map(t => <option key={t} value={t}>{t}</option>)}</select></div>
            <div className="mb-3"><label className="form-label">Condition</label><select className="form-select" name="condition" value={formData.condition || ''} onChange={handleInputChange} required><option value="" disabled>Select condition...</option>{partConditions.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
            <div className="mb-3"><label className="form-label">Original Device Model (if known)</label><input type="text" className="form-control" name="originalDeviceModel" value={formData.originalDeviceModel || ''} onChange={handleInputChange} /></div>
            <div className="mb-3"><label className="form-label">Notes</label><textarea className="form-control" name="notes" value={formData.notes || ''} onChange={handleInputChange}></textarea></div>
            <div className="mb-3"><label className="form-label">Image</label><input id="itemImage" type="file" className="form-control" accept="image/*" onChange={handleImageChange} /></div>
          </>
        );
      case 'for_recycling':
        return (
          <>
            <div className="mb-3"><label className="form-label">Item Description</label><input type="text" className="form-control" name="description" value={formData.description || ''} onChange={handleInputChange} placeholder="e.g., Broken iPhone 11, bag of assorted batteries" required /></div>
            <div className="mb-3"><label className="form-label">Weight (in grams)</label><input type="number" className="form-control" name="weight" value={formData.weight || ''} onChange={handleInputChange} required /></div>
            <div className="mb-3"><label className="form-label">Notes</label><textarea className="form-control" name="notes" value={formData.notes || ''} onChange={handleInputChange}></textarea></div>
            <div className="mb-3"><label className="form-label">Image (Optional)</label><input id="itemImage" type="file" className="form-control" accept="image/*" onChange={handleImageChange} /></div>
          </>
        );
      default:
        return null;
    }
  };

  return (
    <>
      <style>{`
        .card-radio .form-check-input {
            position: absolute;
            opacity: 0;
        }
        .card-radio .form-check-label {
            cursor: pointer;
            border: 2px solid var(--bs-border-color-translucent);
            transition: border-color .15s ease-in-out, box-shadow .15s ease-in-out, background-color .15s ease-in-out;
        }
        .card-radio .form-check-label:hover {
            border-color: var(--bs-primary-border-subtle);
        }
        .card-radio .form-check-input:checked + .form-check-label {
            border-color: var(--bs-primary);
            background-color: var(--bs-primary-bg-subtle);
        }
        .card-radio .form-check-input:focus-visible + .form-check-label {
            box-shadow: 0 0 0 0.25rem rgba(var(--bs-primary-rgb), .25);
        }
      `}</style>
      <div className="card">
        <div className="card-header d-flex justify-content-between align-items-center">
          <h4 className="mb-0">Add Item to Inventory</h4>
          <button className="btn btn-sm btn-outline-secondary" onClick={() => navigate('/app/inventory')}>
            <i className="bi bi-arrow-left me-1"></i> Back to Inventory
          </button>
        </div>
        <div className="card-body">
          {error && <div className="alert alert-danger">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}
          
          <form onSubmit={handleSubmit}>
            <div className="mb-4">
              <h5 className="mb-3">Step 1: Select Item Category</h5>
              <div className="row g-3">
                  <div className="col-md-4">
                      <div className="form-check card-radio">
                          <input className="form-check-input" type="radio" name="itemCategory" id="cat_full_device" value="full_device" checked={category === 'full_device'} onChange={handleCategoryChange} />
                          <label className="form-check-label card h-100" htmlFor="cat_full_device">
                              <div className="card-body text-center p-4">
                                  <i className="bi bi-phone fs-1 mb-2 d-block text-primary"></i>
                                  <h6 className="card-title mb-1">Full Device</h6>
                                  <small className="text-muted">For processing, repair, or refurbishment.</small>
                              </div>
                          </label>
                      </div>
                  </div>
                  <div className="col-md-4">
                      <div className="form-check card-radio">
                          <input className="form-check-input" type="radio" name="itemCategory" id="cat_single_part" value="single_part" checked={category === 'single_part'} onChange={handleCategoryChange} />
                          <label className="form-check-label card h-100" htmlFor="cat_single_part">
                              <div className="card-body text-center p-4">
                                  <i className="bi bi-motherboard fs-1 mb-2 d-block text-primary"></i>
                                  <h6 className="card-title mb-1">Single Part</h6>
                                  <small className="text-muted">A harvested or purchased part to add to stock.</small>
                              </div>
                          </label>
                      </div>
                  </div>
                  <div className="col-md-4">
                      <div className="form-check card-radio">
                          <input className="form-check-input" type="radio" name="itemCategory" id="cat_for_recycling" value="for_recycling" checked={category === 'for_recycling'} onChange={handleCategoryChange} />
                          <label className="form-check-label card h-100" htmlFor="cat_for_recycling">
                              <div className="card-body text-center p-4">
                                  <i className="bi bi-recycle fs-1 mb-2 d-block text-primary"></i>
                                  <h6 className="card-title mb-1">E-Waste</h6>
                                  <small className="text-muted">Item designated for recycling from the start.</small>
                              </div>
                          </label>
                      </div>
                  </div>
              </div>
            </div>

            <hr className="my-4" />

            <div>
              <h5 className="mb-3">Step 2: Enter Item Details</h5>
              <div className="card">
                  <div className="card-body bg-body-tertiary rounded">
                      {renderFormFields()}
                      {imagePreview && <img src={imagePreview} alt="preview" className="img-thumbnail mt-3" style={{maxHeight: '150px', width: 'auto', objectFit: 'cover'}}/>}
                  </div>
              </div>
            </div>
            
            <div className="d-grid mt-4">
              <button type="submit" className="btn btn-primary btn-lg" disabled={isSubmitting}>
                {isSubmitting ? <><span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Adding Item...</> : <><i className="bi bi-plus-circle-fill me-2"></i>Add Item to Inventory</>}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}

export default AddItemToInventory;