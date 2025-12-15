import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, updateDoc, serverTimestamp, writeBatch, collection, query, where, onSnapshot } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebaseConfig';

const processingPhases = [
  { key: 'triage', name: 'Triage & Check-in' },
  { key: 'assessment', name: 'Full Assessment' },
  { key: 'parts_harvesting', name: 'Parts Harvesting' },
  { key: 'reassembly', name: 'Repair & Reassembly' },
  { key: 'qa_prep', name: 'Final QA & System Prep' },
  { key: 'listing_prep', 'name': 'Final Listing Preparation' },
  { key: 'published', name: 'Published' },
  { key: 'archived', name: 'Archived' }
];

const partTypes = ['Screen', 'Battery', 'Camera', 'Motherboard', 'Charging Port', 'Housing', 'Buttons', 'Other'];
const partConditions = ['Excellent', 'Good', 'Fair', 'Poor', 'For Parts/Not Working'];

const InventoryProcessingTimeline = ({ currentPhaseKey }) => {
  const activePhaseIndex = processingPhases.findIndex(p => p.key === currentPhaseKey);
  const relevantPhases = processingPhases.filter(p => p.key !== 'published' && p.key !== 'archived');

  return (
    <div className="mb-4">
      <h5 className="mb-3">Internal Processing Progress</h5>
      <div className="d-flex justify-content-between" style={{overflowX: 'auto'}}>
        {relevantPhases.map((phase, index) => {
          let phaseClass = 'bg-secondary text-white';
          let textClass = 'text-muted';
          if (index < activePhaseIndex) {
            phaseClass = 'bg-success text-white';
            textClass = 'text-dark';
          } else if (index === activePhaseIndex) {
            phaseClass = 'bg-primary text-white';
            textClass = 'text-primary';
          }

          return (
            <div key={phase.key} className="text-center flex-fill position-relative p-2" style={{minWidth: '150px'}}>
              <div className={`badge rounded-pill p-2 px-3 fs-6 ${phaseClass}`}>{index + 1}</div>
              <p className={`mt-2 mb-0 small fw-bold ${textClass}`}>{phase.name}</p>
            </div>
          );
        })}
      </div>
      <hr className="mt-3"/>
    </div>
  );
};


function InventoryItemDetailsView({ currentUser }) {
  const { inventoryId } = useParams();
  const navigate = useNavigate();

  const [itemDetails, setItemDetails] = useState(null);
  const [relatedParts, setRelatedParts] = useState([]);
  const [relatedRecycledItems, setRelatedRecycledItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  // Phase-specific state
  const [selectedPathway, setSelectedPathway] = useState('');
  const [harvestedParts, setHarvestedParts] = useState([]);
  const [newPart, setNewPart] = useState({ partType: 'Other', condition: 'Good', destination: 'salvageable', notes: '', imageFile: null, imagePreview: '', weight: '' });
  const [listingPrepData, setListingPrepData] = useState({ title: '', description: '', price: '', images: [], imagePreviews: [] });
  const [isFinishHarvestingModalOpen, setIsFinishHarvestingModalOpen] = useState(false);
  const [isDirectRecycleModalOpen, setIsDirectRecycleModalOpen] = useState(false);
  const [isRecycleChassisModalOpen, setIsRecycleChassisModalOpen] = useState(false);
  const [recyclingWeight, setRecyclingWeight] = useState('');
  const [isAddPartModalOpen, setIsAddPartModalOpen] = useState(false);
  const [availableParts, setAvailableParts] = useState([]);
  const [billOfMaterials, setBillOfMaterials] = useState([]);
  const [externalPart, setExternalPart] = useState({ name: '', cost: '' });
  const [qaChecklist, setQaChecklist] = useState({ screen: false, charging: false, wifi: false, cellular: false, cameras: false, buttons: false, speakers: false, microphone: false });
  const [cosmeticGrade, setCosmeticGrade] = useState('');

  useEffect(() => {
    if (itemDetails) {
      setListingPrepData(prev => ({ ...prev, title: `${itemDetails.deviceBrand} ${itemDetails.deviceModel} (Refurbished)`, description: itemDetails.conditionDescription || '' }));
      setBillOfMaterials(itemDetails.billOfMaterials || []);
      setQaChecklist(itemDetails.qaChecklist || { screen: false, charging: false, wifi: false, cellular: false, cameras: false, buttons: false, speakers: false, microphone: false });
      setCosmeticGrade(itemDetails.cosmeticGrade || '');
    }
  }, [itemDetails]);

  useEffect(() => {
    if (!inventoryId) {
      setError("Inventory ID is missing.");
      setLoading(false);
      return;
    }
    setLoading(true);

    const itemDocRef = doc(db, "inventory", inventoryId);
    const unsubscribeItem = onSnapshot(itemDocRef, (docSnap) => {
      if (docSnap.exists() && docSnap.data().merchantId === currentUser.uid) {
        setItemDetails({ id: docSnap.id, ...docSnap.data() });
      } else {
        setError("Inventory item not found or you are not authorized to view it.");
        setItemDetails(null);
      }
    }, (err) => {
      console.error("Error fetching inventory item:", err);
      setError("Failed to load item details.");
      setLoading(false);
    });

    const partsQuery = query(collection(db, "harvestedParts"), where("originalDeviceId", "==", inventoryId));
    const unsubscribeParts = onSnapshot(partsQuery, (snapshot) => {
      setRelatedParts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => console.error("Error fetching related parts:", err));

    const recycledQuery = query(collection(db, "recyclingBin"), where("originalDeviceId", "==", inventoryId));
    const unsubscribeRecycled = onSnapshot(recycledQuery, (snapshot) => {
      setRelatedRecycledItems(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    }, (err) => {
      console.error("Error fetching related recycled items:", err);
      setLoading(false);
    });

    return () => {
      unsubscribeItem();
      unsubscribeParts();
      unsubscribeRecycled();
    };
  }, [inventoryId, currentUser.uid]);

  useEffect(() => {
    if (itemDetails?.processingPhase === 'reassembly' && currentUser?.uid) {
      const partsQuery = query(collection(db, "harvestedParts"), where("merchantId", "==", currentUser.uid), where("status", "==", "in_stock"));
      const unsubscribe = onSnapshot(partsQuery, (snapshot) => {
        setAvailableParts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });
      return () => unsubscribe();
    }
  }, [itemDetails?.processingPhase, currentUser.uid]);

  const handleAdvancePhase = async (nextPhaseKey, extraData = {}) => {
    setActionError('');
    setActionSubmitting(true);
    const itemDocRef = doc(db, "inventory", inventoryId);
    try {
      await updateDoc(itemDocRef, { processingPhase: nextPhaseKey, updatedAt: serverTimestamp(), ...extraData });
    } catch (err) {
      console.error("Error advancing phase:", err);
      setActionError("Failed to advance processing phase: " + err.message);
    } finally {
      setActionSubmitting(false);
    }
  };
  
  const handlePathwaySelection = async () => {
    if (!selectedPathway) {
      setActionError("Please select a pathway.");
      return;
    }
    setActionError('');
    setActionSubmitting(true);
    try {
      if (selectedPathway === 'refurbishment') {
        await handleAdvancePhase('qa_prep', { pathway: 'refurbishment' });
      } else if (selectedPathway === 'harvesting') {
        await handleAdvancePhase('parts_harvesting', { pathway: 'harvesting' });
      } else if (selectedPathway === 'recycling') {
        setIsDirectRecycleModalOpen(true);
        // Don't advance phase here, modal will handle it
      }
    } catch (err)  {
      console.error("Error setting pathway:", err);
      setActionError("Failed to set pathway: " + err.message);
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleNewPartChange = (e) => {
    const { name, value } = e.target;
    setNewPart(prev => ({ ...prev, [name]: value }));
  };

  const handleNewPartImageChange = (e) => {
    const file = e.target.files[0];
    if (file) setNewPart(prev => ({ ...prev, imageFile: file, imagePreview: URL.createObjectURL(file) }));
  };

  const handleAddPartToList = (e) => {
    e.preventDefault();
    if (!newPart.partType) {
      setActionError("Please select a part type.");
      return;
    }
    if (newPart.destination === 'ewaste' && (!newPart.weight || parseFloat(newPart.weight) <= 0)) {
      setActionError("A valid, positive weight is required for e-waste parts.");
      return;
    }
    setHarvestedParts(prev => [...prev, { ...newPart, tempId: Date.now() }]);
    setNewPart({ partType: 'Other', condition: 'Good', destination: 'salvageable', notes: '', imageFile: null, imagePreview: '', weight: '' });
    if (document.getElementById('newPartImage')) document.getElementById('newPartImage').value = null;
    setActionError('');
  };
  
  const handleRemovePartFromList = (tempId) => {
    setHarvestedParts(prev => prev.filter(p => p.tempId !== tempId));
  };

  const handleRebuildDecision = async (decision, options = {}) => {
    setIsFinishHarvestingModalOpen(false);
    setActionSubmitting(true);
    setActionError('');
    const itemDocRef = doc(db, "inventory", inventoryId);
    const batch = writeBatch(db);

    try {
      for (const part of harvestedParts) {
        let imageUrl = '';
        if (part.imageFile) {
          const storageRef = ref(storage, `harvestedParts/${inventoryId}/${part.tempId}_${part.imageFile.name}`);
          const snapshot = await uploadBytes(storageRef, part.imageFile);
          imageUrl = await getDownloadURL(snapshot.ref);
        }
        const destCollection = part.destination === 'salvageable' ? 'harvestedParts' : 'recyclingBin';
        const newPartRef = doc(collection(db, destCollection));
        
        const partData = {
          merchantId: currentUser.uid,
          originalDeviceId: inventoryId,
          originalDeviceModel: `${itemDetails.deviceBrand} ${itemDetails.deviceModel}`,
          partType: part.partType,
          condition: part.condition,
          notes: part.notes || null,
          imageUrl: imageUrl,
          [part.destination === 'salvageable' ? 'harvestedAt' : 'discardedAt']: serverTimestamp(),
          status: part.destination === 'salvageable' ? 'in_stock' : 'available'
        };

        if (part.destination === 'ewaste') {
          partData.weight = parseFloat(part.weight);
        }

        batch.set(newPartRef, partData);
      }

      if (decision === 'yes') {
        batch.update(itemDocRef, { processingPhase: 'reassembly', updatedAt: serverTimestamp() });
      } else {
        const { chassisWeight } = options;
        if (!chassisWeight || parseFloat(chassisWeight) <= 0) {
            throw new Error("Chassis weight is missing or invalid.");
        }
        const recyclingBinRef = doc(collection(db, "recyclingBin"));
        batch.set(recyclingBinRef, {
          merchantId: currentUser.uid, originalDeviceId: inventoryId, originalDeviceModel: `${itemDetails.deviceBrand} ${itemDetails.deviceModel}`,
          description: `Device Chassis (Post-Harvesting) for ${itemDetails.deviceBrand} ${itemDetails.deviceModel}`,
          partType: 'Device Chassis (Post-Harvesting)', condition: 'For Parts/Not Working',
          weight: parseFloat(chassisWeight),
          notes: 'Chassis discarded after parts harvesting.', imageUrl: itemDetails.imageUrls?.[0] || '', discardedAt: serverTimestamp(),
          status: 'available'
        });
        batch.update(itemDocRef, { status: 'recycled', processingPhase: 'archived', updatedAt: serverTimestamp() });
      }

      await batch.commit();
      setHarvestedParts([]);
      if (decision === 'no') navigate('/app/inventory', {state: {activeTab: 'recycled'}});
    } catch (err) {
      console.error("Error finalizing harvesting:", err);
      setActionError("Failed to finalize harvesting: " + err.message);
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleAddPartToBom = async (part) => {
    if (part.type === 'inventory') {
      const partDocRef = doc(db, "harvestedParts", part.id);
      await updateDoc(partDocRef, { status: 'used_in_repair' });
    }
    setBillOfMaterials(prev => [...prev, part]);
    setIsAddPartModalOpen(false);
    setExternalPart({ name: '', cost: '' });
  };
  
  const handleSaveBomAndAdvance = async () => {
    await handleAdvancePhase('qa_prep', { billOfMaterials });
  };

  const handleDirectRecycleSubmit = async (e) => {
    e.preventDefault();
    if (!recyclingWeight || parseFloat(recyclingWeight) <= 0) {
        setActionError('A valid, positive weight is required.');
        return;
    }
    setActionError('');
    setActionSubmitting(true);
    const itemDocRef = doc(db, "inventory", inventoryId);
    const batch = writeBatch(db);
    const recyclingBinRef = doc(collection(db, "recyclingBin"));
    try {
        batch.set(recyclingBinRef, {
            merchantId: currentUser.uid,
            originalDeviceId: inventoryId,
            originalDeviceModel: `${itemDetails.deviceBrand} ${itemDetails.deviceModel}`,
            description: `Full Device Assembly: ${itemDetails.deviceBrand} ${itemDetails.deviceModel}`,
            partType: 'Full Device Assembly',
            condition: itemDetails.conditionDescription,
            weight: parseFloat(recyclingWeight),
            notes: 'Device sent directly to recycling pathway.',
            imageUrl: itemDetails.imageUrls?.[0] || '',
            discardedAt: serverTimestamp(),
            status: 'available'
        });
        batch.update(itemDocRef, { status: 'recycled', processingPhase: 'archived', pathway: 'recycling', updatedAt: serverTimestamp() });
        await batch.commit();
        setIsDirectRecycleModalOpen(false);
        setRecyclingWeight('');
        navigate('/app/inventory', {state: {activeTab: 'recycled'}});
    } catch (err) {
        console.error("Error sending to recycle:", err);
        setActionError("Failed to send to recycle: " + err.message);
    } finally {
        setActionSubmitting(false);
    }
  };

  const handleRecycleChassisSubmit = async (e) => {
    e.preventDefault();
    if (!recyclingWeight || parseFloat(recyclingWeight) <= 0) {
        setActionError('A valid, positive weight is required.');
        return;
    }
    await handleRebuildDecision('no', { chassisWeight: recyclingWeight });
    setIsRecycleChassisModalOpen(false);
    setRecyclingWeight('');
  };

  const handleQaChecklistChange = (e) => {
    const { name, checked } = e.target;
    setQaChecklist(prev => ({...prev, [name]: checked}));
  };

  const handleSaveQaAndAdvance = async () => {
    if (Object.values(qaChecklist).some(v => !v)) {
      setActionError("All QA checks must be completed.");
      return;
    }
    if (!cosmeticGrade) {
      setActionError("Please select a cosmetic grade.");
      return;
    }
    await handleAdvancePhase('listing_prep', { qaChecklist, cosmeticGrade });
  };
  
  const handleListingPrepChange = (e) => {
    const { name, value } = e.target;
    setListingPrepData(prev => ({ ...prev, [name]: value }));
  };

  const handleListingPrepImageChange = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 5) { setActionError("You can upload a maximum of 5 images."); return; }
    const previews = files.map(file => URL.createObjectURL(file));
    setListingPrepData(prev => ({ ...prev, images: files, imagePreviews: previews }));
  };

  const handlePublishListing = async (e) => {
    e.preventDefault();
    setActionError('');
    if (!listingPrepData.title || !listingPrepData.price || listingPrepData.images.length === 0) {
      setActionError("Title, price, and at least one image are required."); return;
    }
    setActionSubmitting(true);
    try {
      const batch = writeBatch(db);
      const itemDocRef = doc(db, "inventory", inventoryId);
      const newListingRef = doc(collection(db, "deviceListings"));
      const imageUrls = [];
      for (const image of listingPrepData.images) {
        const imageName = `b2cListings/${newListingRef.id}/${image.name}_${Date.now()}`;
        const storageRef = ref(storage, imageName);
        const snapshot = await uploadBytes(storageRef, image);
        imageUrls.push(await getDownloadURL(snapshot.ref));
      }
      batch.set(newListingRef, {
        sellerId: currentUser.uid, sellerName: currentUser.name, brand: itemDetails.deviceBrand, model: itemDetails.deviceModel,
        condition: 'refurbished', cosmeticGrade: cosmeticGrade, qaChecklist: qaChecklist, description: `**${listingPrepData.title}**\n\n${listingPrepData.description}`,
        askingPrice: parseFloat(listingPrepData.price), imageUrls, status: 'available',
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(), sourceInventoryId: inventoryId, listingType: 'b2c_refurbished'
      });
      batch.update(itemDocRef, { status: 'published', processingPhase: 'published', b2cListingId: newListingRef.id, updatedAt: serverTimestamp() });
      await batch.commit();
    } catch (err) {
      console.error("Error publishing listing:", err);
      setActionError(`Failed to publish: ${err.message}`);
    } finally {
      setActionSubmitting(false);
    }
  };

  const renderProcessingDetails = () => {
    if (!itemDetails) return null;

    const currentPhaseKey = itemDetails.processingPhase || 'triage';
    const currentPhaseIndex = processingPhases.findIndex(p => p.key === currentPhaseKey);
    const isPathwaySelected = !!itemDetails.pathway;
    const isHarvestingPathway = itemDetails.pathway === 'harvesting';
    const isRefurbishmentPathway = itemDetails.pathway === 'refurbishment' || (isHarvestingPathway && currentPhaseIndex >= processingPhases.findIndex(p => p.key === 'reassembly'));

    const getPhaseStatus = (phaseIndex) => {
        if (phaseIndex < currentPhaseIndex) return { text: 'Completed', badge: 'success' };
        if (phaseIndex === currentPhaseIndex) return { text: 'Current Step', badge: 'primary' };
        return { text: 'Pending', badge: 'secondary' };
    };

    const accordionItems = [
      {
        key: 'triage',
        index: 0,
        title: 'Step 1: Triage & Check-in',
        isRendered: true,
        content: (
          <div>
            <p className="text-muted">Device checked in. Ready for assessment.</p>
            {currentPhaseKey === 'triage' && (
                <button className="btn btn-primary" onClick={() => handleAdvancePhase('assessment')} disabled={actionSubmitting}>
                    {actionSubmitting ? 'Updating...' : 'Advance to "Full Assessment"'}
                </button>
            )}
          </div>
        )
      },
      {
        key: 'assessment',
        index: 1,
        title: 'Step 2: Full Assessment & Pathway Designation',
        isRendered: currentPhaseIndex >= 1,
        content: (
          <div>
            {currentPhaseKey === 'assessment' ? (
              <>
                <p>Select the value-recovery pathway for this device.</p>
                <div className="card bg-body-tertiary mb-3"><div className="card-body">
                  <div className="mb-3"><label htmlFor="pathwaySelect" className="form-label">Pathway</label>
                    <select id="pathwaySelect" className="form-select" value={selectedPathway} onChange={(e) => setSelectedPathway(e.target.value)}>
                      <option value="" disabled>Select...</option>
                      <option value="refurbishment">Pathway A: Direct Refurbishment</option>
                      <option value="harvesting">Pathway B: Harvest for Parts</option>
                      <option value="recycling">Pathway C: Direct-to-Recycle</option>
                    </select>
                  </div>
                  <button className="btn btn-primary" onClick={handlePathwaySelection} disabled={actionSubmitting || !selectedPathway}>
                    {actionSubmitting ? 'Confirming...' : 'Confirm Pathway'}
                  </button>
                </div></div>
              </>
            ) : (
              <p><strong>Pathway Chosen:</strong> <span className="text-primary fw-bold text-capitalize">{itemDetails.pathway?.replace(/_/g, ' ')}</span></p>
            )}
          </div>
        )
      },
      {
        key: 'parts_harvesting',
        index: 2,
        title: 'Step 3: Parts Harvesting',
        isRendered: isPathwaySelected && isHarvestingPathway,
        content: (
          <div>
            {currentPhaseKey === 'parts_harvesting' ? (
              <>
                <div className="card bg-body-tertiary mb-4"><div className="card-body">
                  <form onSubmit={handleAddPartToList}><h6>Log a Part</h6>
                    <div className="row g-3">
                      <div className="col-md-6"><label className="form-label">Part Type</label><select name="partType" value={newPart.partType} onChange={handleNewPartChange} className="form-select" required>{partTypes.map(t => <option key={t} value={t}>{t}</option>)}</select></div>
                      <div className="col-md-6"><label className="form-label">Condition</label><select name="condition" value={newPart.condition} onChange={handleNewPartChange} className="form-select" required>{partConditions.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
                      <div className="col-12"><label className="form-label">Destination</label><div><div className="form-check form-check-inline"><input className="form-check-input" type="radio" name="destination" id="destSalvage" value="salvageable" checked={newPart.destination === 'salvageable'} onChange={handleNewPartChange} /><label className="form-check-label" htmlFor="destSalvage">Salvageable</label></div><div className="form-check form-check-inline"><input className="form-check-input" type="radio" name="destination" id="destEwaste" value="ewaste" checked={newPart.destination === 'ewaste'} onChange={handleNewPartChange} /><label className="form-check-label" htmlFor="destEwaste">E-Waste</label></div></div></div>
                      {newPart.destination === 'ewaste' && (<div className="col-md-6"><label className="form-label">Weight (g)</label><input type="number" name="weight" value={newPart.weight} onChange={handleNewPartChange} className="form-control" placeholder="Mandatory for E-waste" required /></div>)}
                      <div className="col-12"><label className="form-label">Part Image (Optional)</label><input type="file" id="newPartImage" className="form-control" accept="image/*" onChange={handleNewPartImageChange} /></div>
                      {newPart.imagePreview && <div className="col-12"><img src={newPart.imagePreview} alt="preview" className="img-thumbnail" style={{maxHeight: '100px'}}/></div>}
                      <div className="col-12"><button type="submit" className="btn btn-success">Add Part to List</button></div>
                    </div>
                  </form>
                </div></div>
                <h6>Parts Logged in this Session ({harvestedParts.length})</h6>
                {harvestedParts.length > 0 && <ul className="list-group mb-3">{harvestedParts.map(p => (<li key={p.tempId} className="list-group-item d-flex justify-content-between align-items-center"><div>{p.imagePreview && <img src={p.imagePreview} alt="part" className="me-3" style={{width: '50px', height: '50px', objectFit: 'cover'}}/>}<strong>{p.partType}</strong> ({p.condition}) - <span className={p.destination === 'salvageable' ? 'text-success' : 'text-danger'}>{p.destination === 'salvageable' ? 'Salvageable' : 'E-Waste'}</span></div><button className="btn btn-sm btn-outline-danger" onClick={() => handleRemovePartFromList(p.tempId)}>Remove</button></li>))}</ul>}
                <button className="btn btn-primary btn-lg" onClick={() => setIsFinishHarvestingModalOpen(true)} disabled={actionSubmitting}>Finish Harvesting</button>
              </>
            ) : (
              <>
                <h6>Harvesting Results</h6>
                <p><strong>Salvaged Parts:</strong> {relatedParts.length}</p>
                <p><strong>E-Waste Items:</strong> {relatedRecycledItems.length}</p>
              </>
            )}
          </div>
        )
      },
      {
        key: 'reassembly',
        index: 3,
        title: 'Step 4: Repair & Reassembly',
        isRendered: isPathwaySelected && isRefurbishmentPathway,
        content: (
          <div>
            <h6>Bill of Materials</h6>
            {billOfMaterials.length > 0 ? <ul className="list-group mb-3">{billOfMaterials.map((p, i) => <li key={i} className="list-group-item">{p.name} {p.cost && `(Cost: PHP ${p.cost})`} - <span className="text-muted text-capitalize">{p.type}</span></li>)}</ul> : <p className="text-muted">No parts logged.</p>}
            {currentPhaseKey === 'reassembly' && (
              <>
                <button className="btn btn-success me-2" onClick={() => setIsAddPartModalOpen(true)}>Add Part to BOM</button>
                <button className="btn btn-primary" onClick={handleSaveBomAndAdvance} disabled={actionSubmitting}>Confirm BOM & Advance to QA</button>
              </>
            )}
          </div>
        )
      },
      {
        key: 'qa_prep',
        index: 4,
        title: 'Step 5: Final QA & System Prep',
        isRendered: isPathwaySelected && isRefurbishmentPathway && currentPhaseIndex >= processingPhases.findIndex(p => p.key === 'qa_prep'),
        content: (
          <div>
            <div className="card bg-body-tertiary mb-3"><div className="card-body">
              <h6>Functional Checklist</h6>
              {Object.keys(qaChecklist).map(key => <div key={key} className="form-check"><input className="form-check-input" type="checkbox" name={key} id={`qa_${key}`} checked={qaChecklist[key]} onChange={handleQaChecklistChange} disabled={currentPhaseKey !== 'qa_prep'} /><label className="form-check-label text-capitalize" htmlFor={`qa_${key}`}>{key.replace(/_/g, ' ')}</label></div>)}
              <hr />
              <label htmlFor="cosmeticGrade" className="form-label">Cosmetic Grade</label>
              <select id="cosmeticGrade" className="form-select" value={cosmeticGrade} onChange={e => setCosmeticGrade(e.target.value)} disabled={currentPhaseKey !== 'qa_prep'}>
                <option value="" disabled>Select a grade...</option>
                <option value="A-Grade (Mint)">A-Grade (Mint)</option>
                <option value="B-Grade (Good)">B-Grade (Good)</option>
                <option value="C-Grade (Fair)">C-Grade (Fair)</option>
              </select>
            </div></div>
            {currentPhaseKey === 'qa_prep' && (
              <button className="btn btn-primary" onClick={handleSaveQaAndAdvance} disabled={actionSubmitting || Object.values(qaChecklist).some(v => !v) || !cosmeticGrade}>Advance to Listing Prep</button>
            )}
          </div>
        )
      },
      {
        key: 'listing_prep',
        index: 5,
        title: 'Step 6: Final Listing Preparation',
        isRendered: isPathwaySelected && isRefurbishmentPathway && currentPhaseIndex >= processingPhases.findIndex(p => p.key === 'listing_prep'),
        content: (
          <div>
            {currentPhaseKey === 'listing_prep' ? (
              <div className="card bg-body-tertiary mb-4"><div className="card-body">
                <form onSubmit={handlePublishListing}>
                  <div className="mb-3"><label htmlFor="listingTitle" className="form-label">Listing Title</label><input type="text" className="form-control" id="listingTitle" name="title" value={listingPrepData.title} onChange={handleListingPrepChange} required /></div>
                  <div className="mb-3"><label htmlFor="listingDescription" className="form-label">Description</label><textarea className="form-control" id="listingDescription" name="description" rows="4" value={listingPrepData.description} onChange={handleListingPrepChange}></textarea></div>
                  <div className="mb-3"><label htmlFor="listingPrice" className="form-label">Sale Price (PHP)</label><input type="number" className="form-control" id="listingPrice" name="price" value={listingPrepData.price} onChange={handleListingPrepChange} required min="1" /></div>
                  <div className="mb-3"><label htmlFor="listingImages" className="form-label">Listing Images (up to 5)</label><input type="file" className="form-control" id="listingImages" multiple accept="image/*" onChange={handleListingPrepImageChange} required />
                    {listingPrepData.imagePreviews.length > 0 && <div className="mt-2 d-flex flex-wrap gap-2">{listingPrepData.imagePreviews.map((preview, index) => <img key={index} src={preview} alt="Preview" style={{ width: '100px', height: '100px', objectFit: 'cover', borderRadius: '4px' }} />)}</div>}
                  </div>
                  <button type="submit" className="btn btn-primary btn-lg" disabled={actionSubmitting}>{actionSubmitting ? 'Publishing...' : 'Publish to Marketplace'}</button>
                </form>
              </div></div>
            ) : itemDetails.b2cListingId && (
              <div className="alert alert-success">This item is published on the marketplace. <button className="btn btn-link p-0" onClick={() => navigate(`/app/b2c-listing-details/${itemDetails.b2cListingId}`)}>View Listing</button></div>
            )}
          </div>
        )
      },
    ];

    return (
      <div className="accordion" id="processingStepsAccordion">
        {accordionItems.filter(item => item.isRendered).map(item => {
          const status = getPhaseStatus(item.index);
          const isCurrent = status.text === 'Current Step';
          const isFuture = status.text === 'Pending';
          return (
            <div className="accordion-item" key={item.key}>
              <h2 className="accordion-header" id={`heading-${item.key}`}>
                <button
                  className={`accordion-button ${!isCurrent ? 'collapsed' : ''}`}
                  type="button"
                  data-bs-toggle="collapse"
                  data-bs-target={`#collapse-${item.key}`}
                  aria-expanded={isCurrent}
                  aria-controls={`collapse-${item.key}`}
                  disabled={isFuture}
                >
                  <span className={`badge bg-${status.badge} me-3`}>{status.text}</span>
                  {item.title}
                </button>
              </h2>
              <div
                id={`collapse-${item.key}`}
                className={`accordion-collapse collapse ${isCurrent ? 'show' : ''}`}
                aria-labelledby={`heading-${item.key}`}
                data-bs-parent="#processingStepsAccordion"
              >
                <div className="accordion-body">
                  {item.content}
                </div>
              </div>
            </div>
          )
        })}
        {itemDetails.processingPhase === 'published' && <div className="alert alert-success mt-3"><h5>Process Complete</h5>This item is published on the marketplace.</div>}
        {itemDetails.processingPhase === 'archived' && <div className="alert alert-secondary mt-3"><h5>Process Complete</h5>This item has been archived and sent to recycling.</div>}
      </div>
    );
  };

  if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '80vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
  if (error) return <div className="alert alert-danger">{error} <button onClick={() => navigate('/app/inventory')} className="btn btn-link">Back</button></div>;
  if (!itemDetails) return <div className="alert alert-warning">Item not found. <button onClick={() => navigate('/app/inventory')} className="btn btn-link">Back</button></div>;
  
  return (
    <>
      <div>
        <button onClick={() => navigate('/app/inventory')} className="btn btn-outline-secondary mb-3"><i className="bi bi-arrow-left me-2"></i>Back to Inventory</button>
        <div className="row">
          <div className="col-lg-4 mb-4">
            <div className="card h-100">
              <div className="card-header"><h5 className="mb-0">Device Overview</h5></div>
              <div className="card-body">
                <img src={itemDetails.imageUrls?.[0] || 'https://via.placeholder.com/400'} alt={`${itemDetails.deviceBrand} ${itemDetails.deviceModel}`} className="img-fluid rounded mb-3" style={{maxHeight: '250px', objectFit: 'contain', width: '100%'}}/>
                <h3 className="card-title">{itemDetails.deviceBrand} {itemDetails.deviceModel}</h3>
                <p className="mb-1"><strong>Condition:</strong> {itemDetails.conditionDescription}</p>
                <p className="mb-1"><strong>Purchase Price:</strong> PHP {itemDetails.purchasePrice?.toLocaleString()}</p>
                <p className="text-muted mb-3"><small><strong>Acquired:</strong> {itemDetails.purchaseDate?.toDate().toLocaleString()}</small></p>
                <hr/>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <strong>Status:</strong> <span className={`badge fs-6 ${itemDetails.status === 'published' ? 'bg-success' : itemDetails.status === 'recycled' ? 'bg-secondary' : 'bg-primary'}`}>{itemDetails.status?.replace(/_/g, ' ')}</span>
                </div>
                <div className="d-flex justify-content-between align-items-center">
                  <strong>Original Transaction:</strong>
                  {itemDetails.originalRequestId ?
                    <button className="btn btn-link p-0" onClick={() => navigate(`/app/service-request-details/${itemDetails.originalRequestId}`)}>View Details</button>
                    : <span className="text-muted">N/A (Manual Entry)</span>}
                </div>
              </div>
            </div>
          </div>
          <div className="col-lg-8 mb-4">
            <div className="card">
              <div className="card-header"><h5 className="mb-0">Processing Workflow</h5></div>
              <div className="card-body">
                <InventoryProcessingTimeline currentPhaseKey={itemDetails.processingPhase || 'triage'} />
                {actionError && <div className="alert alert-danger">{actionError}</div>}
                {renderProcessingDetails()}
              </div>
            </div>
          </div>
        </div>
      </div>

      {isFinishHarvestingModalOpen && (
        <div className="modal fade show" style={{ display: 'block' }}><div className="modal-dialog modal-dialog-centered"><div className="modal-content">
          <div className="modal-header"><h5 className="modal-title">Finish Harvesting</h5><button type="button" className="btn-close" onClick={() => setIsFinishHarvestingModalOpen(false)}></button></div>
          <div className="modal-body"><p>You have logged {harvestedParts.length} part(s).</p><p>Will you proceed to rebuild this device's chassis?</p></div>
          <div className="modal-footer">
            <button type="button" className="btn btn-danger" onClick={() => { setIsFinishHarvestingModalOpen(false); setRecyclingWeight(''); setIsRecycleChassisModalOpen(true); }} disabled={actionSubmitting}>No, discard chassis</button>
            <button type="button" className="btn btn-success" onClick={() => handleRebuildDecision('yes')} disabled={actionSubmitting}>Yes, proceed to reassembly</button>
          </div>
        </div></div></div>
      )}
      {isDirectRecycleModalOpen && (
        <div className="modal fade show" style={{ display: 'block' }}><div className="modal-dialog modal-dialog-centered"><div className="modal-content">
          <form onSubmit={handleDirectRecycleSubmit}>
            <div className="modal-header"><h5 className="modal-title">Confirm Direct-to-Recycle</h5><button type="button" className="btn-close" onClick={() => setIsDirectRecycleModalOpen(false)}></button></div>
            <div className="modal-body">
              {actionError && <div className="alert alert-danger">{actionError}</div>}
              <p>Please provide the weight of the item being sent to recycling.</p>
              <div className="mb-3"><label htmlFor="recyclingWeight" className="form-label">Weight (g)</label><input type="number" id="recyclingWeight" className="form-control" value={recyclingWeight} onChange={(e) => setRecyclingWeight(e.target.value)} required /></div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setIsDirectRecycleModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-danger" disabled={actionSubmitting}>{actionSubmitting ? 'Processing...' : 'Confirm & Recycle'}</button>
            </div>
          </form>
        </div></div></div>
      )}
      {isRecycleChassisModalOpen && (
        <div className="modal fade show" style={{ display: 'block' }}><div className="modal-dialog modal-dialog-centered"><div className="modal-content">
          <form onSubmit={handleRecycleChassisSubmit}>
            <div className="modal-header"><h5 className="modal-title">Recycle Device Chassis</h5><button type="button" className="btn-close" onClick={() => setIsRecycleChassisModalOpen(false)}></button></div>
            <div className="modal-body">
              {actionError && <div className="alert alert-danger">{actionError}</div>}
              <p>Please provide the weight of the remaining chassis to be recycled.</p>
              <div className="mb-3"><label htmlFor="chassisWeight" className="form-label">Chassis Weight (g)</label><input type="number" id="chassisWeight" className="form-control" value={recyclingWeight} onChange={(e) => setRecyclingWeight(e.target.value)} required /></div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setIsRecycleChassisModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-danger" disabled={actionSubmitting}>{actionSubmitting ? 'Processing...' : 'Confirm & Recycle Chassis'}</button>
            </div>
          </form>
        </div></div></div>
      )}
      {isAddPartModalOpen && (
        <div className="modal fade show" style={{ display: 'block' }}><div className="modal-dialog modal-lg"><div className="modal-content">
            <div className="modal-header"><h5 className="modal-title">Add Replacement Part</h5><button type="button" className="btn-close" onClick={() => setIsAddPartModalOpen(false)}></button></div>
            <div className="modal-body">
                <h6>From Inventory</h6>
                {availableParts.length > 0 ? <ul className="list-group mb-3" style={{maxHeight: '200px', overflowY: 'auto'}}>{availableParts.map(p => <li key={p.id} className="list-group-item d-flex justify-content-between align-items-center"><span>{p.partType} from {p.originalDeviceModel} ({p.condition})</span><button className="btn btn-sm btn-success" onClick={() => handleAddPartToBom({ type: 'inventory', id: p.id, name: `${p.partType} (from ${p.originalDeviceModel})` })}>Use Part</button></li>)}</ul> : <p className="text-muted">No salvageable parts in stock.</p>}
                <hr />
                <h6>External Part</h6>
                <div className="row g-2">
                    <div className="col-md-8"><label className="form-label">Part Name</label><input type="text" className="form-control" value={externalPart.name} onChange={e => setExternalPart(p => ({...p, name: e.target.value}))} placeholder="e.g., New OEM Battery" /></div>
                    <div className="col-md-4"><label className="form-label">Cost (PHP)</label><input type="number" className="form-control" value={externalPart.cost} onChange={e => setExternalPart(p => ({...p, cost: e.target.value}))} /></div>
                </div>
                <button className="btn btn-sm btn-primary mt-2" onClick={() => handleAddPartToBom({ type: 'external', ...externalPart })} disabled={!externalPart.name}>Add External Part</button>
            </div>
        </div></div></div>
      )}
      {(isFinishHarvestingModalOpen || isAddPartModalOpen || isDirectRecycleModalOpen || isRecycleChassisModalOpen) && <div className="modal-backdrop fade show"></div>}
    </>
  );
}

export default InventoryItemDetailsView;