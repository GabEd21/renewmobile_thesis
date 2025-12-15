import React, { useState, useEffect } from 'react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../firebaseConfig';

const AVAILABLE_SERVICES = [
  "iPhone Screen Repair",
  "Samsung Battery Replacement",
  "Water Damage Repair",
  "Data Recovery",
  "General Diagnostics",
  "Software Troubleshooting"
];

const AVAILABLE_MATERIALS = [
  "Batteries",
  "Screens (LCD, OLED)",
  "PCBs (Printed Circuit Boards)",
  "Plastics",
  "Precious Metals (Gold, Silver, etc.)",
  "Cables & Wires"
];

function UserProfileManager({ user, onUpdateName, onUpdatePassword, onDeleteAccount, onUpdateMerchantProfile, onVerificationSubmit, appLoading, appError, appSuccessMessage, clearAppMessages }) {
  const [localNewName, setLocalNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  
  const [merchantData, setMerchantData] = useState({
    address: '',
    businessHours: '',
    services: [],
  });
  
  const [nameLoading, setNameLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [merchantLoading, setMerchantLoading] = useState(false);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [verificationFiles, setVerificationFiles] = useState({ dtiPermit: null, validId: null });
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [recyclerData, setRecyclerData] = useState({
    specializedMaterials: [],
    certifications: '',
  });
  const [recyclerLoading, setRecyclerLoading] = useState(false);

  // Portfolio state
  const [portfolio, setPortfolio] = useState([]);
  const [newPortfolioItem, setNewPortfolioItem] = useState({ imageFile: null, caption: '' });
  
  const [localError, setLocalError] = useState('');
  const [localSuccess, setLocalSuccess] = useState('');

  useEffect(() => {
    if (user) {
      setLocalNewName(user.name || '');
      if (user.role === 'merchant') {
        setMerchantData({
          address: user.address || '',
          businessHours: user.businessHours || '',
          services: user.services || [],
        });
        setPortfolio(user.portfolio || []);
      }
      if (user.role === 'recycler') {
        setRecyclerData({
          specializedMaterials: user.specializedMaterials || [],
          certifications: user.certifications || '',
        });
      }
    }
  }, [user]);

  useEffect(() => {
    // Clear local messages if global messages appear or user changes
    setLocalError('');
    setLocalSuccess('');
  }, [appError, appSuccessMessage, user]);

  const handleMerchantProfileChange = (e) => {
    const { name, value } = e.target;
    setMerchantData(prev => ({ ...prev, [name]: value }));
  };

  const handleServiceChange = (e) => {
      const { value, checked } = e.target;
      setMerchantData(prev => {
          const currentServices = prev.services;
          if (checked) {
              return { ...prev, services: [...currentServices, value] };
          } else {
              return { ...prev, services: currentServices.filter(s => s !== value) };
          }
      });
  };

  const handleMerchantProfileSubmit = async (e) => {
      e.preventDefault();
      setLocalError('');
      setLocalSuccess('');
      clearAppMessages();
      setMerchantLoading(true);
      try {
          await onUpdateMerchantProfile(merchantData);
          setLocalSuccess("Business information updated successfully!");
      } catch (err) {
          // App.jsx will set global error
      } finally {
          setMerchantLoading(false);
      }
  };

  const handleRecyclerProfileChange = (e) => {
    const { name, value } = e.target;
    setRecyclerData(prev => ({ ...prev, [name]: value }));
  };

  const handleMaterialChange = (e) => {
      const { value, checked } = e.target;
      setRecyclerData(prev => {
          const currentMaterials = prev.specializedMaterials;
          if (checked) {
              return { ...prev, specializedMaterials: [...currentMaterials, value] };
          } else {
              return { ...prev, specializedMaterials: currentMaterials.filter(s => s !== value) };
          }
      });
  };

  const handleRecyclerProfileSubmit = async (e) => {
      e.preventDefault();
      setLocalError('');
      setLocalSuccess('');
      clearAppMessages();
      setRecyclerLoading(true);
      try {
          await onUpdateMerchantProfile(recyclerData); // Re-using this prop for general profile updates
          setLocalSuccess("Recycler profile updated successfully!");
      } catch (err) {
          // App.jsx will set global error
      } finally {
          setRecyclerLoading(false);
      }
  };

  const handlePortfolioImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
        setNewPortfolioItem(prev => ({ ...prev, imageFile: file }));
    }
  };

  const handlePortfolioCaptionChange = (e) => {
    setNewPortfolioItem(prev => ({ ...prev, caption: e.target.value }));
  };

  const handleAddPortfolioItem = async (e) => {
    e.preventDefault();
    if (!newPortfolioItem.imageFile) {
      setLocalError("Please select an image for the portfolio item.");
      return;
    }
    setPortfolioLoading(true);
    setLocalError('');
    clearAppMessages();
    try {
      const imageRef = ref(storage, `portfolios/${user.uid}/${Date.now()}_${newPortfolioItem.imageFile.name}`);
      const snapshot = await uploadBytes(imageRef, newPortfolioItem.imageFile);
      const imageUrl = await getDownloadURL(snapshot.ref);
      const newItem = { imageUrl, caption: newPortfolioItem.caption };
      const newPortfolio = [...portfolio, newItem];
      await onUpdateMerchantProfile({ portfolio: newPortfolio });
      setPortfolio(newPortfolio);
      setNewPortfolioItem({ imageFile: null, caption: '' });
      e.target.reset();
      setLocalSuccess("Portfolio item added successfully!");
    } catch (err) {
      setLocalError(`Failed to add portfolio item: ${err.message}`);
    } finally {
      setPortfolioLoading(false);
    }
  };

  const handleDeletePortfolioItem = async (indexToDelete) => {
    if (!window.confirm("Are you sure you want to delete this portfolio item?")) return;
    setPortfolioLoading(true);
    setLocalError('');
    clearAppMessages();
    try {
      const newPortfolio = portfolio.filter((_, index) => index !== indexToDelete);
      await onUpdateMerchantProfile({ portfolio: newPortfolio });
      setPortfolio(newPortfolio);
      setLocalSuccess("Portfolio item deleted.");
    } catch (err) {
      setLocalError(`Failed to delete portfolio item: ${err.message}`);
    } finally {
      setPortfolioLoading(false);
    }
  };

  const handleFileChange = (e) => {
    const { name, files } = e.target;
    if (files[0]) {
        setVerificationFiles(prev => ({ ...prev, [name]: files[0] }));
    }
  };

  const handleVerificationSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setLocalSuccess('');
    clearAppMessages();
    if (!verificationFiles.dtiPermit || !verificationFiles.validId) {
        setLocalError("Both DTI Permit and Valid ID are required for verification.");
        return;
    }
    setVerificationLoading(true);
    try {
        await onVerificationSubmit(verificationFiles);
        // Success message will be handled by App.jsx
    } catch (err) {
        // Error message will be handled by App.jsx
    } finally {
        setVerificationLoading(false);
    }
  };

  const handleNameUpdateSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setLocalSuccess('');
    clearAppMessages(); // Clear global messages before new action
    if (!localNewName.trim()) {
      setLocalError("Name cannot be empty.");
      return;
    }
    setNameLoading(true);
    try {
      await onUpdateName(localNewName.trim());
      setLocalSuccess("Name updated successfully!"); // Local feedback
    } catch (err) {
      // App.jsx will set global error
    } finally {
      setNameLoading(false);
    }
  };

  const handlePasswordUpdateSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setLocalSuccess('');
    clearAppMessages();
    if (!newPassword) {
      setLocalError("New password cannot be empty.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setLocalError("New passwords do not match.");
      return;
    }
    setPasswordLoading(true);
    try {
      await onUpdatePassword(newPassword);
      setLocalSuccess("Password updated successfully! You might need to log in again with your new password if prompted by the system.");
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      // App.jsx will set global error
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleDeleteAccountConfirm = async () => {
    setLocalError('');
    setLocalSuccess('');
    clearAppMessages();
    if (window.confirm("Are you sure you want to delete your account? This action cannot be undone.")) {
      setDeleteLoading(true);
      try {
        await onDeleteAccount();
      } catch (err) {
        // App.jsx will set global error
      } finally {
        setDeleteLoading(false);
      }
    }
  };

  return (
    <div className="card shadow-sm">
        <div className="card-header">
            <h4 className="mb-0">Profile & Settings</h4>
        </div>
        <div className="card-body p-4">
            {appError && <div className="alert alert-danger">{appError}</div>}
            {appSuccessMessage && <div className="alert alert-success">{appSuccessMessage}</div>}
            {localError && <div className="alert alert-warning">{localError}</div>}
            {localSuccess && <div className="alert alert-info">{localSuccess}</div>}

            {/* Change Name Form */}
            <form onSubmit={handleNameUpdateSubmit}>
                <h5>Update Personal Information</h5>
                <div className="mb-3">
                <label htmlFor="profileName" className="form-label">Full Name</label>
                <input
                    type="text"
                    className="form-control"
                    id="profileName"
                    value={localNewName}
                    onChange={(e) => setLocalNewName(e.target.value)}
                    required
                    disabled={nameLoading || appLoading}
                />
                </div>
                <button type="submit" className="btn btn-primary" disabled={nameLoading || appLoading}>
                {nameLoading ? 'Saving...' : <><i className="bi bi-floppy-fill me-2"></i>Save Name</>}
                </button>
            </form>

            {user.role === 'merchant' && (
              <>
                <hr className="my-4"/>
                <form onSubmit={handleMerchantProfileSubmit}>
                    <h5>Update Business Information</h5>
                    <div className="mb-3">
                        <label htmlFor="address" className="form-label">Business Address</label>
                        <input type="text" className="form-control" id="address" name="address" value={merchantData.address} onChange={handleMerchantProfileChange} placeholder="e.g. 123 Tech Street, Circuit City" />
                    </div>
                    <div className="mb-3">
                        <label htmlFor="businessHours" className="form-label">Business Hours</label>
                        <input type="text" className="form-control" id="businessHours" name="businessHours" value={merchantData.businessHours} onChange={handleMerchantProfileChange} placeholder="e.g. Mon-Fri 9AM-6PM" />
                    </div>
                    <div className="mb-3">
                        <label className="form-label">Services Offered</label>
                        <div className="row">
                        {AVAILABLE_SERVICES.map(service => (
                            <div className="col-md-6" key={service}>
                                <div className="form-check">
                                    <input className="form-check-input" type="checkbox" value={service} id={`service-${service.replace(/\s+/g, '-')}`} checked={merchantData.services.includes(service)} onChange={handleServiceChange} />
                                    <label className="form-check-label" htmlFor={`service-${service.replace(/\s+/g, '-')}`}>{service}</label>
                                </div>
                            </div>
                        ))}
                        </div>
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={merchantLoading || appLoading}>
                        {merchantLoading ? 'Saving...' : <><i className="bi bi-building-fill-gear me-2"></i>Save Business Info</>}
                    </button>
                </form>
                
                <hr className="my-4"/>

                <h5>Business Verification</h5>
                {(() => {
                  const status = user.verificationStatus || 'unverified';
                  switch (status) {
                    case 'verified':
                      return <div className="alert alert-success"><i className="bi bi-patch-check-fill me-2"></i>Your business is verified.</div>;
                    case 'pending':
                      return <div className="alert alert-warning"><i className="bi bi-hourglass-split me-2"></i>Your verification documents are pending review.</div>;
                    case 'rejected':
                      return (
                        <>
                          <div className="alert alert-danger">
                            <h5 className="alert-heading">Verification Rejected</h5>
                            <p><strong>Reason:</strong> {user.verificationRejectionReason || 'No reason provided.'}</p>
                            <p className="mb-0">Please review the reason, correct any issues, and resubmit your documents below.</p>
                          </div>
                          <form onSubmit={handleVerificationSubmit} className="card bg-body-tertiary p-3">
                            <div className="mb-3">
                                <label htmlFor="dtiPermit" className="form-label">DTI Business Permit</label>
                                <input type="file" className="form-control" name="dtiPermit" id="dtiPermit" onChange={handleFileChange} required />
                            </div>
                            <div className="mb-3">
                                <label htmlFor="validId" className="form-label">Valid ID</label>
                                <input type="file" className="form-control" name="validId" id="validId" onChange={handleFileChange} required />
                            </div>
                            <button type="submit" className="btn btn-primary" disabled={verificationLoading || appLoading}>
                                {verificationLoading ? 'Submitting...' : 'Resubmit for Verification'}
                            </button>
                          </form>
                        </>
                      );
                    default: // 'unverified'
                      return (
                        <div className="card bg-body-tertiary">
                          <div className="card-body">
                            <p>Verify your business to increase customer trust. Upload the required documents to start.</p>
                            <form onSubmit={handleVerificationSubmit}>
                              <div className="mb-3">
                                  <label htmlFor="dtiPermit" className="form-label">DTI Business Permit</label>
                                  <input type="file" className="form-control" name="dtiPermit" id="dtiPermit" onChange={handleFileChange} required />
                              </div>
                              <div className="mb-3">
                                  <label htmlFor="validId" className="form-label">Valid ID</label>
                                  <input type="file" className="form-control" name="validId" id="validId" onChange={handleFileChange} required />
                              </div>
                              <button type="submit" className="btn btn-primary" disabled={verificationLoading || appLoading}>
                                  {verificationLoading ? 'Submitting...' : 'Submit for Verification'}
                              </button>
                            </form>
                          </div>
                        </div>
                      );
                  }
                })()}

                <hr className="my-4" />
                
                <h5>My Portfolio</h5>
                <div className="card bg-body-tertiary mb-3">
                  <div className="card-body">
                    <form onSubmit={handleAddPortfolioItem}>
                      <h6>Add New Portfolio Item</h6>
                      <div className="mb-3">
                        <label htmlFor="portfolioImage" className="form-label">Image</label>
                        <input type="file" className="form-control" id="portfolioImage" accept="image/*" onChange={handlePortfolioImageChange} required />
                      </div>
                      <div className="mb-3">
                        <label htmlFor="portfolioCaption" className="form-label">Caption</label>
                        <input type="text" className="form-control" id="portfolioCaption" value={newPortfolioItem.caption} onChange={handlePortfolioCaptionChange} placeholder="e.g., Before/After screen repair" />
                      </div>
                      <button type="submit" className="btn btn-success" disabled={portfolioLoading || appLoading}>
                        {portfolioLoading ? 'Adding...' : <><i className="bi bi-plus-circle-fill me-2"></i>Add to Portfolio</>}
                      </button>
                    </form>
                  </div>
                </div>

                <h6>Current Portfolio ({portfolio.length} items)</h6>
                {portfolio.length > 0 ? (
                  <div className="row g-3">
                    {portfolio.map((item, index) => (
                      <div className="col-md-6 col-lg-4" key={index}>
                        <div className="card">
                          <img src={item.imageUrl} className="card-img-top" alt="Portfolio item" style={{height: '180px', objectFit: 'cover'}} />
                          <div className="card-body">
                            <p className="card-text small fst-italic">{item.caption || 'No caption'}</p>
                            <button className="btn btn-sm btn-outline-danger" onClick={() => handleDeletePortfolioItem(index)} disabled={portfolioLoading || appLoading}>
                              <i className="bi bi-trash3 me-1"></i>Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : <p className="text-muted">Your portfolio is empty. Add some examples of your work!</p>}
              </>
            )}

            {user.role === 'recycler' && (
              <>
                <hr className="my-4"/>
                <form onSubmit={handleRecyclerProfileSubmit}>
                    <h5>Update Recycler Profile</h5>
                    <div className="mb-3">
                        <label className="form-label">Specialized Materials</label>
                        <div className="row">
                        {AVAILABLE_MATERIALS.map(material => (
                            <div className="col-md-6" key={material}>
                                <div className="form-check">
                                    <input className="form-check-input" type="checkbox" value={material} id={`material-${material.replace(/\s+/g, '-')}`} checked={(recyclerData.specializedMaterials || []).includes(material)} onChange={handleMaterialChange} />
                                    <label className="form-check-label" htmlFor={`material-${material.replace(/\s+/g, '-')}`}>{material}</label>
                                </div>
                            </div>
                        ))}
                        </div>
                    </div>
                    <div className="mb-3">
                        <label htmlFor="certifications" className="form-label">Certifications</label>
                        <input type="text" className="form-control" id="certifications" name="certifications" value={recyclerData.certifications} onChange={handleRecyclerProfileChange} placeholder="e.g. DENR Accredited, ISO 14001" />
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={recyclerLoading || appLoading}>
                        {recyclerLoading ? 'Saving...' : <><i className="bi bi-recycle me-2"></i>Save Recycler Info</>}
                    </button>
                </form>
              </>
            )}

            <hr className="my-4"/>

            {/* Change Password Form */}
            <form onSubmit={handlePasswordUpdateSubmit}>
                <h5>Change Password</h5>
                <div className="mb-3">
                <label htmlFor="newPassword">New Password</label>
                <input
                    type="password"
                    className="form-control"
                    id="newPassword"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    disabled={passwordLoading || appLoading}
                    placeholder="Enter a new secure password"
                />
                </div>
                <div className="mb-3">
                <label htmlFor="confirmNewPassword">Confirm New Password</label>
                <input
                    type="password"
                    className="form-control"
                    id="confirmNewPassword"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    required
                    disabled={passwordLoading || appLoading}
                    placeholder="Confirm your new password"
                />
                </div>
                <button type="submit" className="btn btn-warning" disabled={passwordLoading || appLoading}>
                {passwordLoading ? 'Updating...' : <><i className="bi bi-shield-lock-fill me-2"></i>Update Password</>}
                </button>
            </form>

            <hr className="my-4"/>

            {/* Delete Account Section */}
            <div>
                <h5>Delete Account</h5>
                <p className="text-danger">This action is irreversible. All your data will be permanently removed.</p>
                <button className="btn btn-danger" onClick={handleDeleteAccountConfirm} disabled={deleteLoading || appLoading}>
                {deleteLoading ? 'Deleting...' : <><i className="bi bi-trash3-fill me-2"></i>Delete My Account</>}
                </button>
            </div>
        </div>
    </div>
  );
}

export default UserProfileManager;