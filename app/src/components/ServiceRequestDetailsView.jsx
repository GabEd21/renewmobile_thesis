import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { doc, onSnapshot, updateDoc, serverTimestamp, collection, addDoc, writeBatch, getDoc, query, where, runTransaction, getDocs, limit, orderBy, arrayUnion } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebaseConfig';
import TransactionTimeline from './TransactionTimeline';
import { getTransactionTimeliness } from '../utils/timeliness';

const StarRatingInput = ({ label, rating, onRatingChange }) => (
    <div className="mb-3">
        <label className="form-label fw-bold">{label}</label>
        <div>
            {[1, 2, 3, 4, 5].map(star => (
                <button
                    type="button"
                    key={star}
                    className={`btn btn-link p-1 ${star <= rating ? 'text-warning' : 'text-secondary'}`}
                    onClick={() => onRatingChange(star)}
                    style={{ textDecoration: 'none', fontSize: '1.5rem', border: 'none', background: 'none', boxShadow: 'none' }}
                >
                    <i className={`bi ${star <= rating ? 'bi-star-fill' : 'bi-star'}`}></i>
                </button>
            ))}
        </div>
    </div>
);


function ServiceRequestDetailsView({ currentUser }) {
  const { serviceRequestId } = useParams();
  const navigate = useNavigate();

  const [requestDetails, setRequestDetails] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  // State for Edit Modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editFormData, setEditFormData] = useState(null);
  const [editReason, setEditReason] = useState('');
  const changeReasons = [
    'Correction of error',
    'Customer request',
    'Logistics update',
    'Price adjustment',
    'Partial refund',
    'Other (see notes)'
  ];

  // State for modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalContent, setModalContent] = useState({ type: '', data: {} });
  
  // B2C Payment Proof
  const [paymentProofFile, setPaymentProofFile] = useState(null);
  const [paymentProofPreview, setPaymentProofPreview] = useState('');
  
  // B2C Shipment
  const [shipmentTrackingNumber, setShipmentTrackingNumber] = useState('');

  // B2C Customer Receipt Proof
  const [customerReceiptProofFile, setCustomerReceiptProofFile] = useState(null);
  const [customerReceiptProofPreview, setCustomerReceiptProofPreview] = useState('');

  // State for C2B flow
  const [logisticsMethod, setLogisticsMethod] = useState('');
  const [meetupLocation, setMeetupLocation] = useState('');
  const [meetupDateTime, setMeetupDateTime] = useState('');
  const [customerShipmentProofFile, setCustomerShipmentProofFile] = useState(null);
  const [customerShipmentProofPreview, setCustomerShipmentProofPreview] = useState('');
  const [customerShipmentTrackingNumber, setCustomerShipmentTrackingNumber] = useState('');
  const [merchantReceiptProofFile, setMerchantReceiptProofFile] = useState(null);
  const [merchantReceiptProofPreview, setMerchantReceiptProofPreview] = useState('');
  const [merchantPaymentProofFile, setMerchantPaymentProofFile] = useState(null);
  const [merchantPaymentProofPreview, setMerchantPaymentProofPreview] = useState('');

  // State for Review Modal
  const [ratings, setRatings] = useState({ responsiveness: 0, fairness: 0, quality: 0, professionalism: 0 });
  const [reviewText, setReviewText] = useState('');

  // State for Dispute
  const [disputeId, setDisputeId] = useState(null);
  const [disputeReason, setDisputeReason] = useState('');

  // State for Timeliness
  const [timeliness, setTimeliness] = useState(null);


  useEffect(() => {
    if (!serviceRequestId) {
      setError("Service Request ID is missing.");
      setLoading(false);
      return;
    }

    setLoading(true);
    const requestDocRef = doc(db, "serviceRequests", serviceRequestId);

    const unsubscribeRequest = onSnapshot(requestDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = { id: docSnap.id, ...docSnap.data() };
        if (data.customerId !== currentUser.uid && data.merchantId !== currentUser.uid && currentUser.role !== 'admin') {
          setError("You are not authorized to view this request.");
          setRequestDetails(null);
        } else {
          setRequestDetails(data);
          setTimeliness(getTransactionTimeliness(data));
          if (data.hasDispute) {
            const disputesQuery = query(collection(db, 'disputes'), where('serviceRequestId', '==', serviceRequestId), limit(1));
            getDocs(disputesQuery).then(snapshot => {
                if (!snapshot.empty) {
                    setDisputeId(snapshot.docs[0].id);
                }
            });
          }
        }
      } else {
        setError("Service request not found.");
      }
      setLoading(false);
    }, (err) => {
      console.error("Error fetching service request:", err);
      setError("Failed to load request details.");
      setLoading(false);
    });
    
    const logsQuery = query(collection(db, "serviceRequests", serviceRequestId, "activityLogs"), orderBy("timestamp", "desc"));
    const unsubscribeLogs = onSnapshot(logsQuery, (snapshot) => {
        setActivityLogs(snapshot.docs.map(doc => ({id: doc.id, ...doc.data()})));
    });

    return () => {
        unsubscribeRequest();
        unsubscribeLogs();
    };
  }, [serviceRequestId, currentUser.uid, currentUser.role]);

  const clearActionMessages = () => {
    setActionError('');
    setActionSuccess('');
  };

  const handleStatusUpdate = async (newStatus, actionData = {}) => {
    const { successMessage, extraData = {}, logMessage, notificationMessage } = actionData;

    clearActionMessages();
    setActionSubmitting(true);

    const batch = writeBatch(db);
    const requestDocRef = doc(db, "serviceRequests", serviceRequestId);

    batch.update(requestDocRef, {
        status: newStatus,
        updatedAt: serverTimestamp(),
        ...extraData
    });

    const finalLogMessage = logMessage || `Status updated to ${newStatus.replace(/_/g, ' ')} by ${currentUser.name}.`;
    const newLogRef = doc(collection(requestDocRef, "activityLogs"));
    batch.set(newLogRef, {
        message: finalLogMessage,
        user: { uid: currentUser.uid, name: currentUser.name },
        timestamp: serverTimestamp()
    });

    if (notificationMessage) {
        const recipientId = currentUser.uid === requestDetails.customerId ? requestDetails.merchantId : requestDetails.customerId;
        const newNotifRef = doc(collection(db, "notifications"));
        batch.set(newNotifRef, {
            userId: recipientId,
            message: notificationMessage,
            link: `/app/service-request-details/${serviceRequestId}`,
            isRead: false,
            timestamp: serverTimestamp()
        });
    }

    if (newStatus === 'customer_accepted_merchant_offer' || newStatus === 'cancelled_by_merchant') {
        if (requestDetails.relatedListingId) {
            const listingDocRef = doc(db, "deviceListings", requestDetails.relatedListingId);
            const listingStatus = newStatus === 'cancelled_by_merchant' ? 'available' : 'on_hold';
            batch.update(listingDocRef, { status: listingStatus });
        }
    }

    try {
        await batch.commit();
        setActionSuccess(successMessage || `Status updated successfully.`);
        closeModal();
    } catch (err) {
        console.error(`Error updating status to ${newStatus}:`, err);
        setActionError(`Failed to update status: ${err.message}`);
    } finally {
        setActionSubmitting(false);
    }
  };

  const handleCompleteTransaction = async () => {
    setActionSubmitting(true);
    const requestRef = doc(db, "serviceRequests", serviceRequestId);
    const merchantRef = requestDetails.merchantId ? doc(db, "users", requestDetails.merchantId) : null;

    try {
        await runTransaction(db, async (transaction) => {
            let merchantData = null;
            if (merchantRef) {
                const merchantDoc = await transaction.get(merchantRef);
                if (!merchantDoc.exists()) {
                    throw new Error("Merchant document not found!");
                }
                merchantData = merchantDoc.data();
            }

            const logColRef = collection(requestRef, "activityLogs");

            if (requestDetails.requestType === 'merchant_device_purchase_offer') {
                const inventoryRef = doc(collection(db, "inventory"));
                transaction.set(inventoryRef, {
                    merchantId: requestDetails.merchantId,
                    deviceBrand: requestDetails.deviceBrand,
                    deviceModel: requestDetails.deviceModel,
                    conditionDescription: requestDetails.conditionDescription,
                    purchasePrice: requestDetails.merchantOfferAmount,
                    purchaseDate: serverTimestamp(),
                    imageUrls: requestDetails.imageUrls || [],
                    status: 'in_stock',
                    processingPhase: 'triage',
                    originalRequestId: serviceRequestId,
                });
                transaction.update(requestRef, { status: 'completed', inventoryId: inventoryRef.id, updatedAt: serverTimestamp() });
                if (requestDetails.relatedListingId) {
                    const listingDocRef = doc(db, "deviceListings", requestDetails.relatedListingId);
                    transaction.update(listingDocRef, { status: 'sold' });
                }
                transaction.set(doc(logColRef), { message: 'Transaction completed by customer. Item added to merchant inventory.', user: { uid: currentUser.uid, name: currentUser.name }, timestamp: serverTimestamp() });
            
            } else if (requestDetails.requestType === 'b2c_purchase_request') {
                const listingSnap = await getDoc(doc(db, "deviceListings", requestDetails.relatedListingId));
                if (listingSnap.exists()) {
                    const listingData = listingSnap.data();
                    if (listingData.listingType === 'b2c_refurbished' && listingData.sourceInventoryId) {
                        const inventoryItemRef = doc(db, "inventory", listingData.sourceInventoryId);
                        transaction.update(inventoryItemRef, { status: 'sold' });
                    } else if (listingData.listingType === 'b2c_part' && listingData.sourcePartId) {
                        const partRef = doc(db, "harvestedParts", listingData.sourcePartId);
                        transaction.update(partRef, { status: 'sold' });
                    }
                    transaction.update(listingSnap.ref, { status: 'sold' });
                }
                transaction.update(requestRef, { status: 'completed', updatedAt: serverTimestamp() });
                transaction.set(doc(logColRef), { message: 'Transaction completed by merchant.', user: { uid: currentUser.uid, name: currentUser.name }, timestamp: serverTimestamp() });

                if (merchantRef) {
                    const currentSales = merchantData.salesCompletedCount || 0;
                    transaction.update(merchantRef, { salesCompletedCount: currentSales + 1 });
                }

            } else if (requestDetails.requestType.startsWith('fix_')) {
                transaction.update(requestRef, { status: 'completed', updatedAt: serverTimestamp() });
                transaction.set(doc(logColRef), { message: 'Transaction marked as complete.', user: { uid: currentUser.uid, name: currentUser.name }, timestamp: serverTimestamp() });

                if (merchantRef) {
                    const currentRepairs = merchantData.repairsCompletedCount || 0;
                    transaction.update(merchantRef, { repairsCompletedCount: currentRepairs + 1 });
                }

            } else {
                transaction.update(requestRef, { status: 'completed', updatedAt: serverTimestamp() });
                transaction.set(doc(logColRef), { message: 'Transaction marked as complete.', user: { uid: currentUser.uid, name: currentUser.name }, timestamp: serverTimestamp() });
            }
        });
        setActionSuccess("Transaction completed successfully!");
    } catch (err) {
        console.error("Error completing transaction:", err);
        setActionError(`Failed to complete transaction: ${err.message}`);
    } finally {
        setActionSubmitting(false);
    }
  };

  const uploadFileAndGetURL = async (file, path) => {
    const storageRef = ref(storage, path);
    const snapshot = await uploadBytes(storageRef, file);
    return await getDownloadURL(snapshot.ref);
  };

  const handleCustomerShipmentSubmit = async (e) => {
    e.preventDefault();
    clearActionMessages();
    if (!logisticsMethod) {
      setActionError("Please select a logistics method.");
      return;
    }
    
    if (logisticsMethod === 'Meet-up') {
      if (!meetupLocation || !meetupDateTime) {
        setActionError("Please select a location and propose a date/time for the meet-up.");
        return;
      }
      setActionSubmitting(true);
      await handleStatusUpdate('logistics_arranged_by_customer', {
        successMessage: 'Meet-up details submitted.',
        extraData: {
          logisticsMethod,
          meetupLocation,
          meetupDateTime,
        },
        logMessage: `Customer arranged for meet-up at ${meetupLocation}.`,
        notificationMessage: `${currentUser.name} has arranged for a meet-up for request #${serviceRequestId.substring(0, 8)}.`
      });
    } else { // Courier
      if (!customerShipmentProofFile && !customerShipmentTrackingNumber) {
        setActionError("Please provide a tracking number or a photo of the waybill.");
        return;
      }
      setActionSubmitting(true);
      try {
        let proofUrl = '';
        if (customerShipmentProofFile) {
          proofUrl = await uploadFileAndGetURL(customerShipmentProofFile, `shipmentProofs/${serviceRequestId}/${customerShipmentProofFile.name}`);
        }
        await handleStatusUpdate('device_shipped_by_customer', {
          successMessage: 'Shipment details submitted.',
          extraData: {
            logisticsMethod,
            customerShipmentProofImageUrl: proofUrl,
            customerShipmentTrackingNumber,
          },
          logMessage: `Customer submitted shipment details. Method: ${logisticsMethod}.`,
          notificationMessage: `${currentUser.name} has shipped the device for request #${serviceRequestId.substring(0, 8)}.`
        });
      } catch (err) {
        setActionError(`Submission failed: ${err.message}`);
        setActionSubmitting(false);
      }
    }
  };

  const handleMerchantReceiptSubmit = async (e) => {
    e.preventDefault();
    clearActionMessages();
    if (!merchantReceiptProofFile) { setActionError("A photo of the received item is mandatory."); return; }

    setActionSubmitting(true);
    try {
        const proofUrl = await uploadFileAndGetURL(merchantReceiptProofFile, `receiptProofs/${serviceRequestId}/${merchantReceiptProofFile.name}`);
        await handleStatusUpdate('device_verified_by_merchant', {
            successMessage: 'Device receipt confirmed.',
            extraData: { merchantReceiptProofImageUrl: proofUrl },
            logMessage: 'Merchant verified device receipt and uploaded proof.',
            notificationMessage: `${currentUser.name} has verified receipt of your device.`
        });
    } catch (err) {
        setActionError(`Confirmation failed: ${err.message}`);
        setActionSubmitting(false);
    }
  };

  const handleMerchantPaymentSubmit = async (e) => {
    e.preventDefault();
    clearActionMessages();
    if (!merchantPaymentProofFile) { setActionError("Payment proof is mandatory."); return; }

    setActionSubmitting(true);
    try {
        const proofUrl = await uploadFileAndGetURL(merchantPaymentProofFile, `merchantPaymentProofs/${serviceRequestId}/${merchantPaymentProofFile.name}`);
        await handleStatusUpdate('payment_proof_uploaded_by_merchant', {
            successMessage: 'Payment proof uploaded.',
            extraData: { merchantPaymentProofImageUrl: proofUrl },
            logMessage: 'Merchant uploaded payment proof.',
            notificationMessage: `${currentUser.name} has sent payment and uploaded proof.`
        });
    } catch (err) {
        setActionError(`Upload failed: ${err.message}`);
        setActionSubmitting(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (Object.values(ratings).some(r => r === 0)) {
        setActionError("Please provide a rating for all categories.");
        return;
    }
    setActionSubmitting(true);
    clearActionMessages();

    const merchantRef = doc(db, "users", requestDetails.merchantId);
    const requestRef = doc(db, "serviceRequests", serviceRequestId);
    const reviewRef = doc(collection(db, "reviews"));

    try {
        await runTransaction(db, async (transaction) => {
            const merchantDoc = await transaction.get(merchantRef);
            if (!merchantDoc.exists()) {
                throw new Error("Merchant document not found!");
            }
            const merchantData = merchantDoc.data();

            const oldRatingCount = merchantData.ratingCount || 0;
            const newRatingCount = oldRatingCount + 1;

            const overallRating = (ratings.responsiveness + ratings.fairness + ratings.quality + ratings.professionalism) / 4;

            const newAvgOverall = ((merchantData.avgOverall || 0) * oldRatingCount + overallRating) / newRatingCount;
            const newAvgResponsiveness = ((merchantData.avgResponsiveness || 0) * oldRatingCount + ratings.responsiveness) / newRatingCount;
            const newAvgFairness = ((merchantData.avgFairness || 0) * oldRatingCount + ratings.fairness) / newRatingCount;
            const newAvgQuality = ((merchantData.avgQuality || 0) * oldRatingCount + ratings.quality) / newRatingCount;
            const newAvgProfessionalism = ((merchantData.avgProfessionalism || 0) * oldRatingCount + ratings.professionalism) / newRatingCount;

            transaction.set(reviewRef, {
                merchantId: requestDetails.merchantId,
                merchantName: requestDetails.merchantName,
                customerId: currentUser.uid,
                customerName: currentUser.name,
                serviceRequestId: serviceRequestId,
                ratings: ratings,
                overallRating: overallRating,
                reviewText: reviewText,
                createdAt: serverTimestamp()
            });

            transaction.update(merchantRef, {
                ratingCount: newRatingCount,
                avgOverall: newAvgOverall,
                avgResponsiveness: newAvgResponsiveness,
                avgFairness: newAvgFairness,
                avgQuality: newAvgQuality,
                avgProfessionalism: newAvgProfessionalism
            });

            transaction.update(requestRef, { reviewSubmitted: true });
        });

        setActionSuccess("Thank you for your review!");
        closeModal();
    } catch (err) {
        console.error("Error submitting review:", err);
        setActionError(`Failed to submit review: ${err.message}`);
    } finally {
        setActionSubmitting(false);
    }
  };
  
  const handleB2CPaymentUpload = async (e) => {
    e.preventDefault();
    clearActionMessages();
    if (!paymentProofFile) { setActionError("Please select a file to upload."); return; }

    setActionSubmitting(true);
    try {
        const downloadURL = await uploadFileAndGetURL(paymentProofFile, `paymentProofs/${serviceRequestId}/${paymentProofFile.name}`);
        await handleStatusUpdate('payment_proof_uploaded_by_customer', {
            successMessage: 'Payment proof uploaded successfully.',
            extraData: { paymentProofImageUrl: downloadURL },
            logMessage: 'Customer uploaded payment proof.',
            notificationMessage: `${requestDetails.customerName} has uploaded payment proof for order #${serviceRequestId.substring(0, 8)}.`
        });
    } catch (err) {
        setActionError(`Upload failed: ${err.message}`);
        setActionSubmitting(false);
    }
  };

  const handleCustomerReceiptSubmit = async (e) => {
    e.preventDefault();
    clearActionMessages();
    if (!customerReceiptProofFile) { setActionError("A photo of the received item is mandatory."); return; }

    setActionSubmitting(true);
    try {
        const proofUrl = await uploadFileAndGetURL(customerReceiptProofFile, `customerReceiptProofs/${serviceRequestId}/${customerReceiptProofFile.name}`);
        await handleStatusUpdate('received_by_customer', {
            successMessage: 'Item receipt confirmed.',
            extraData: { customerReceiptProofImageUrl: proofUrl },
            logMessage: 'Customer confirmed item receipt and uploaded proof.',
            notificationMessage: `${currentUser.name} has confirmed receipt of their order.`
        });
    } catch (err) {
        setActionError(`Confirmation failed: ${err.message}`);
        setActionSubmitting(false);
    }
  };

  const handleReportIssueSubmit = async (e) => {
    e.preventDefault();
    if (!disputeReason.trim()) {
      setActionError("Please provide a reason for the dispute.");
      return;
    }
    setActionSubmitting(true);
    
    const batch = writeBatch(db);
    const requestDocRef = doc(db, "serviceRequests", serviceRequestId);
    const newDisputeRef = doc(collection(db, "disputes"));

    batch.set(newDisputeRef, {
        serviceRequestId: serviceRequestId,
        customerId: requestDetails.customerId,
        customerName: requestDetails.customerName,
        merchantId: requestDetails.merchantId,
        merchantName: requestDetails.merchantName,
        reason: disputeReason.trim(),
        status: 'open',
        createdAt: serverTimestamp(),
    });

    batch.update(requestDocRef, { hasDispute: true });

    const newNotifRef = doc(collection(db, "notifications"));
    batch.set(newNotifRef, {
        userId: requestDetails.merchantId,
        message: `${currentUser.name} has opened a dispute for your transaction #${serviceRequestId.substring(0,8)}.`,
        link: `/app/dispute/${newDisputeRef.id}`,
        isRead: false,
        timestamp: serverTimestamp()
    });
    
    try {
        await batch.commit();
        closeModal();
        setDisputeReason('');
        navigate(`/app/dispute/${newDisputeRef.id}`);
    } catch(err) {
        console.error("Error creating dispute:", err);
        setActionError("Failed to create dispute: " + err.message);
    } finally {
        setActionSubmitting(false);
    }
  }

  const handleSendReminder = async () => {
    if (!timeliness?.isOverdue) return;
    setActionSubmitting(true);
    clearActionMessages();

    const recipientId = (timeliness.code === 'OFFER_EXPIRED' || (timeliness.code === 'SHIPPING_OVERDUE' && requestDetails.status === 'customer_accepted_merchant_offer'))
        ? requestDetails.customerId
        : requestDetails.merchantId;

    const batch = writeBatch(db);
    const requestDocRef = doc(db, "serviceRequests", serviceRequestId);
    
    batch.update(requestDocRef, { lastReminderSentAt: serverTimestamp() });

    const newNotifRef = doc(collection(db, "notifications"));
    batch.set(newNotifRef, {
        userId: recipientId,
        message: `This is a reminder to take action on your transaction for the ${requestDetails.deviceBrand} ${requestDetails.deviceModel}.`,
        link: `/app/service-request-details/${serviceRequestId}`,
        isRead: false,
        timestamp: serverTimestamp()
    });

    try {
        await batch.commit();
        setActionSuccess("Reminder sent successfully.");
    } catch (err) {
        console.error("Error sending reminder:", err);
        setActionError("Failed to send reminder: " + err.message);
    } finally {
        setActionSubmitting(false);
    }
  };

  const handleCancelTransaction = async () => {
    if (!timeliness?.isOverdue || !window.confirm("Are you sure you want to cancel this transaction due to inactivity? This will negatively affect the other user's reliability score.")) return;
    
    setActionSubmitting(true);
    clearActionMessages();

    const unresponsiveUserId = (timeliness.code === 'OFFER_EXPIRED' || (timeliness.code === 'SHIPPING_OVERDUE' && requestDetails.status === 'customer_accepted_merchant_offer'))
        ? requestDetails.customerId
        : requestDetails.merchantId;
    
    const cancellationReason = "Cancelled due to inactivity from the other party.";

    const batch = writeBatch(db);
    const requestDocRef = doc(db, "serviceRequests", serviceRequestId);
    const unresponsiveUserDocRef = doc(db, "users", unresponsiveUserId);

    batch.update(requestDocRef, {
        status: 'cancelled',
        cancellationReason: cancellationReason,
        updatedAt: serverTimestamp()
    });

    if (requestDetails.relatedListingId) {
        const listingDocRef = doc(db, "deviceListings", requestDetails.relatedListingId);
        batch.update(listingDocRef, { status: 'available' });
    }

    batch.update(unresponsiveUserDocRef, {
        reliabilityStrikes: arrayUnion({
            timestamp: serverTimestamp(),
            reason: `Failed to respond to transaction #${serviceRequestId.substring(0,8)}`,
            serviceRequestId: serviceRequestId
        })
    });

    try {
        await batch.commit();
        setActionSuccess("Transaction cancelled successfully.");
    } catch (err) {
        console.error("Error cancelling transaction:", err);
        setActionError("Failed to cancel transaction: " + err.message);
    } finally {
        setActionSubmitting(false);
    }
  };

  const openEditModal = () => {
    const dataToEdit = { ...requestDetails };
    if (dataToEdit.meetupDateTime?.toDate) {
      const date = dataToEdit.meetupDateTime.toDate();
      const timezoneOffset = date.getTimezoneOffset() * 60000;
      const localISOTime = new Date(date - timezoneOffset).toISOString().slice(0, 16);
      dataToEdit.meetupDateTime = localISOTime;
    }
    setEditFormData(dataToEdit);
    setEditReason('');
    clearActionMessages();
    setIsEditModalOpen(true);
  };

  const closeEditModal = () => {
    setIsEditModalOpen(false);
    setEditFormData(null);
    setEditReason('');
  };

  const handleEditFormChange = (e) => {
    const { name, value, type } = e.target;
    const val = type === 'number' ? (value === '' ? '' : parseFloat(value)) : value;
    setEditFormData(prev => ({ ...prev, [name]: val }));
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editReason) {
      setActionError("Please select a reason for the changes.");
      return;
    }
    setActionSubmitting(true);
    clearActionMessages();

    const batch = writeBatch(db);
    const requestDocRef = doc(db, "serviceRequests", serviceRequestId);

    const originalData = requestDetails;
    const newData = editFormData;

    let changesLog = [];
    const fieldsToCompare = [ 'deviceBrand', 'deviceModel', 'conditionDescription', 'merchantOfferAmount', 'quoteAmount', 'totalAmount', 'deliveryAddress', 'trackingNumber', 'customerShipmentTrackingNumber', 'logisticsMethod', 'meetupLocation' ];
    fieldsToCompare.forEach(field => {
        const originalValue = originalData[field] || '';
        const newValue = newData[field] || '';
        if (typeof originalValue === 'number' || typeof newValue === 'number') {
            if (parseFloat(originalValue || 0) !== parseFloat(newValue || 0)) {
                changesLog.push(`${field} from ${originalValue || 0} to ${newValue || 0}`);
            }
        } else if (originalValue !== newValue) {
            changesLog.push(`${field} updated`);
        }
    });

    const originalDateStr = originalData.meetupDateTime?.toDate ? originalData.meetupDateTime.toDate().toISOString() : originalData.meetupDateTime || '';
    const newDateStr = newData.meetupDateTime || '';
    if (newDateStr && new Date(originalDateStr).toISOString() !== new Date(newDateStr).toISOString()) {
        changesLog.push(`meetupDateTime updated`);
    }

    const finalLogMessage = `Transaction edited by ${currentUser.name}. Reason: ${editReason}. ${changesLog.length > 0 ? 'Changes: ' + changesLog.join(', ') + '.' : 'Notes updated without changing key fields.'}`;
    
    const updateData = { ...newData };
    if (updateData.meetupDateTime && typeof updateData.meetupDateTime === 'string') {
        updateData.meetupDateTime = new Date(updateData.meetupDateTime);
    }
    updateData.updatedAt = serverTimestamp();

    batch.update(requestDocRef, updateData);

    const newLogRef = doc(collection(requestDocRef, "activityLogs"));
    batch.set(newLogRef, {
      message: finalLogMessage,
      user: { uid: currentUser.uid, name: currentUser.name },
      timestamp: serverTimestamp(),
      type: 'edit',
      reason: editReason
    });

    try {
      await batch.commit();
      setActionSuccess("Transaction updated successfully.");
      closeEditModal();
    } catch (err) {
      console.error("Error updating transaction:", err);
      setActionError(`Failed to update transaction: ${err.message}`);
    } finally {
      setActionSubmitting(false);
    }
  };

  const openModal = (type, data = {}) => {
    clearActionMessages();
    setModalContent({ type, data });
    setIsModalOpen(true);
  };
  
  const closeModal = () => {
    setIsModalOpen(false);
    // Reset all modal-specific states
    setLogisticsMethod('');
    setMeetupLocation('');
    setMeetupDateTime('');
    setCustomerShipmentProofFile(null);
    setCustomerShipmentProofPreview('');
    setCustomerShipmentTrackingNumber('');
    setMerchantReceiptProofFile(null);
    setMerchantReceiptProofPreview('');
    setMerchantPaymentProofFile(null);
    setMerchantPaymentProofPreview('');
    setPaymentProofFile(null);
    setPaymentProofPreview('');
    setCustomerReceiptProofFile(null);
    setCustomerReceiptProofPreview('');
    setReviewText('');
    setRatings({ responsiveness: 0, fairness: 0, quality: 0, professionalism: 0 });
    setDisputeReason('');
  };

  const renderStatusBadge = (status) => {
    let badgeClass = 'secondary';
    if (status?.includes('pending') || status?.includes('review') || status?.includes('progress')) badgeClass = 'warning';
    else if (status?.includes('accepted') || status?.includes('verified') || status?.includes('shipped') || status?.includes('received_by_customer') || status?.includes('ready_for_pickup') || status?.includes('logistics_arranged')) badgeClass = 'primary';
    else if (status?.includes('completed')) badgeClass = 'success';
    else if (status?.includes('rejected') || status?.includes('cancelled')) badgeClass = 'danger';
    else if (status?.includes('uploaded') || status?.includes('provided')) badgeClass = 'info';
    return <span className={`badge bg-${badgeClass}`}>{status?.replace(/_/g, ' ')}</span>;
  };

  const renderOverdueActions = () => {
    if (!timeliness?.isOverdue) return null;

    let isWaitingParty = false;
    if (timeliness.code === 'OFFER_EXPIRED' && currentUser.uid === requestDetails.merchantId) isWaitingParty = true;
    if (timeliness.code === 'SHIPPING_OVERDUE' && requestDetails.status === 'customer_accepted_merchant_offer' && currentUser.uid === requestDetails.merchantId) isWaitingParty = true;
    if (timeliness.code === 'SHIPPING_OVERDUE' && requestDetails.status === 'payment_verified_by_merchant' && currentUser.uid === requestDetails.customerId) isWaitingParty = true;
    
    if (!isWaitingParty) return null;

    const reminderSentRecently = requestDetails.lastReminderSentAt && (new Date() - requestDetails.lastReminderSentAt.toDate()) < 24 * 60 * 60 * 1000;

    return (
        <div className="alert alert-danger mt-3">
            <h5 className="alert-heading">This Transaction is Overdue</h5>
            <p>The other party has not taken action in the required time.</p>
            <hr />
            <div className="d-flex gap-2 flex-wrap">
                <button className="btn btn-warning" onClick={handleSendReminder} disabled={reminderSentRecently || actionSubmitting}>
                    <i className="bi bi-bell-fill me-1"></i> {reminderSentRecently ? 'Reminder Sent' : 'Send Reminder'}
                </button>
                <button className="btn btn-danger" onClick={handleCancelTransaction} disabled={actionSubmitting}>
                    <i className="bi bi-x-octagon-fill me-1"></i> Cancel Transaction
                </button>
            </div>
            {reminderSentRecently && <small className="d-block text-muted mt-2">You can send another reminder in 24 hours.</small>}
        </div>
    );
  };
  
  const canReportIssue = requestDetails?.status === 'completed' && !requestDetails.hasDispute && requestDetails.updatedAt && (new Date() - requestDetails.updatedAt.toDate()) < 14 * 24 * 60 * 60 * 1000;

  const renderCustomerActions = () => {
    const { status, requestType } = requestDetails;
    return (
        <>
            {status === 'pending_customer_review' && (
                <>
                    <button className="btn btn-success me-2" onClick={() => handleStatusUpdate('customer_accepted_merchant_offer', { successMessage: 'Offer accepted!', logMessage: 'Customer accepted merchant offer.', notificationMessage: `${currentUser.name} accepted your offer for the ${requestDetails.deviceBrand} ${requestDetails.deviceModel}.` })} disabled={actionSubmitting}><i className="bi bi-check-circle-fill me-2"></i>Accept Offer</button>
                    <button className="btn btn-danger" onClick={() => handleStatusUpdate('customer_rejected_merchant_offer', { successMessage: 'Offer rejected.', logMessage: 'Customer rejected merchant offer.', notificationMessage: `${currentUser.name} rejected your offer.`})} disabled={actionSubmitting}><i className="bi bi-x-circle-fill me-2"></i>Reject Offer</button>
                </>
            )}
             {status === 'customer_accepted_merchant_offer' && (
                 <button className="btn btn-primary" onClick={() => openModal('customer_shipment')} disabled={actionSubmitting}><i className="bi bi-truck me-2"></i>Submit Shipment Details</button>
            )}
            {status === 'quote_provided' && (
                <>
                    <button className="btn btn-success me-2" onClick={() => handleStatusUpdate('quote_accepted_by_customer', { successMessage: 'Quote accepted.', logMessage: 'Customer accepted repair quote.', notificationMessage: `${currentUser.name} accepted your repair quote.` })} disabled={actionSubmitting}><i className="bi bi-check-circle-fill me-2"></i>Accept Quote</button>
                    <button className="btn btn-danger" onClick={() => handleStatusUpdate('quote_rejected_by_customer', { successMessage: 'Quote rejected.', logMessage: 'Customer rejected repair quote.', notificationMessage: `${currentUser.name} rejected your repair quote.` })} disabled={actionSubmitting}><i className="bi bi-x-circle-fill me-2"></i>Reject Quote</button>
                </>
            )}
            {(status === 'pending_payment' || status === 'quote_accepted_by_customer') && (
                <button className="btn btn-primary" onClick={() => openModal('b2c_payment_upload')} disabled={actionSubmitting}><i className="bi bi-credit-card me-2"></i>Upload Payment Proof</button>
            )}
            {(status === 'shipped' || status === 'ready_for_pickup') && requestType === 'b2c_purchase_request' && (
                <button className="btn btn-success" onClick={() => openModal('customer_receipt')} disabled={actionSubmitting}><i className="bi bi-box-seam me-2"></i>Confirm Item Receipt</button>
            )}
            {status === 'payment_proof_uploaded_by_merchant' && (
                <button className="btn btn-success" onClick={handleCompleteTransaction} disabled={actionSubmitting}><i className="bi bi-patch-check-fill me-2"></i>Confirm Payment & Complete</button>
            )}
            {status === 'completed_by_merchant' && (
                 <button className="btn btn-success" onClick={handleCompleteTransaction} disabled={actionSubmitting}><i className="bi bi-patch-check-fill me-2"></i>Confirm & Complete Transaction</button>
            )}
            {status === 'completed' && !requestDetails.reviewSubmitted && (
                <button className="btn btn-info" onClick={() => openModal('leave_review')} disabled={actionSubmitting}><i className="bi bi-star-fill me-2"></i>Leave a Review</button>
            )}
            {canReportIssue && (
                <button className="btn btn-outline-danger" onClick={() => openModal('report_issue')} disabled={actionSubmitting}><i className="bi bi-shield-exclamation me-2"></i>Report an Issue</button>
            )}
            {requestDetails.hasDispute && disputeId && (
                <button className="btn btn-danger" onClick={() => navigate(`/app/dispute/${disputeId}`)}><i className="bi bi-shield-exclamation me-2"></i>View Dispute</button>
            )}
        </>
    );
  };
  
  const renderMerchantActions = () => {
    const { status, requestType } = requestDetails;
    return (
        <>
            {!status.startsWith('cancelled') && (
                <button className="btn btn-warning" onClick={openEditModal} disabled={actionSubmitting}>
                    <i className="bi bi-pencil-square me-2"></i>Edit / Override Transaction
                </button>
            )}
            {(status === 'device_shipped_by_customer' || status === 'logistics_arranged_by_customer') && (
                <button className="btn btn-primary" onClick={() => openModal('merchant_receipt')} disabled={actionSubmitting}><i className="bi bi-box-seam me-2"></i>Verify Device Reception</button>
            )}
            {status === 'device_verified_by_merchant' && (
                <button className="btn btn-primary" onClick={() => openModal('merchant_payment')} disabled={actionSubmitting}><i className="bi bi-credit-card me-2"></i>Upload Payment Proof</button>
            )}
            {status === 'payment_proof_uploaded_by_customer' && (
                <>
                    <button className="btn btn-success me-2" onClick={() => handleStatusUpdate('payment_verified_by_merchant', { successMessage: 'Payment verified.', logMessage: 'Merchant verified payment.', notificationMessage: `Your payment for order #${serviceRequestId.substring(0,8)} has been verified.` })} disabled={actionSubmitting}><i className="bi bi-check-circle-fill me-2"></i>Verify Payment</button>
                    <button className="btn btn-danger" onClick={() => handleStatusUpdate('cancelled_by_merchant', { successMessage: 'Order cancelled.', logMessage: 'Merchant cancelled the order.', notificationMessage: `Your order #${serviceRequestId.substring(0,8)} was cancelled by the merchant.` })} disabled={actionSubmitting}><i className="bi bi-x-circle-fill me-2"></i>Cancel Order</button>
                </>
            )}
            {(status === 'payment_verified_by_merchant' && requestType === 'b2c_purchase_request') && (
                (requestDetails.logisticsMethod === 'Meet-up')
                ? <button className="btn btn-primary" onClick={() => handleStatusUpdate('ready_for_pickup', { successMessage: 'Status updated to Ready for Pickup.', logMessage: 'Merchant confirmed readiness for meet-up.', notificationMessage: `Your order is now ready for pickup!` })} disabled={actionSubmitting}><i className="bi bi-person-check-fill me-2"></i>Confirm Ready for Pickup</button>
                : <button className="btn btn-primary" onClick={() => openModal('confirm_shipment')} disabled={actionSubmitting}><i className="bi bi-truck me-2"></i>Confirm Shipment</button>
            )}
            {(status === 'received_by_customer' && requestType === 'b2c_purchase_request') && (
                <button className="btn btn-success" onClick={handleCompleteTransaction} disabled={actionSubmitting}><i className="bi bi-patch-check-fill me-2"></i>Complete Transaction</button>
            )}
            {requestDetails.hasDispute && disputeId && (
                <button className="btn btn-danger" onClick={() => navigate(`/app/dispute/${disputeId}`)}><i className="bi bi-shield-exclamation me-2"></i>View Dispute</button>
            )}
        </>
    );
  };

  const renderModal = () => {
    if (!isModalOpen) return null;
    
    let modalTitle = '';
    let modalBody = null;

    switch (modalContent.type) {
        case 'customer_shipment':
            modalTitle = 'Submit Logistics Details';
            modalBody = (
                <form onSubmit={handleCustomerShipmentSubmit}>
                    <div className="mb-3">
                        <label className="form-label">Logistics Method</label>
                        <select className="form-select" value={logisticsMethod} onChange={(e) => setLogisticsMethod(e.target.value)} required>
                            <option value="" disabled>Select a method...</option>
                            <option value="Meet-up">Meet-up</option>
                            <option value="Local Courier">Local Courier</option>
                            <option value="National Delivery">National Delivery</option>
                        </select>
                    </div>
                    {logisticsMethod === 'Meet-up' && (
                        <>
                            <div className="mb-3">
                                <label className="form-label">Meet-up Location</label>
                                <select className="form-select" value={meetupLocation} onChange={(e) => setMeetupLocation(e.target.value)} required>
                                    <option value="" disabled>Select a location...</option>
                                    <option value="SM Megamall">SM Megamall</option>
                                    <option value="Trinoma">Trinoma</option>
                                    <option value="Mall of Asia">Mall of Asia</option>
                                </select>
                            </div>
                            <div className="mb-3">
                                <label htmlFor="meetupDateTime" className="form-label">Proposed Date & Time</label>
                                <input type="datetime-local" id="meetupDateTime" className="form-control" value={meetupDateTime} onChange={(e) => setMeetupDateTime(e.target.value)} required />
                            </div>
                        </>
                    )}
                    {(logisticsMethod === 'Local Courier' || logisticsMethod === 'National Delivery') && (
                         <>
                            <div className="alert alert-info">Please ship to: {requestDetails.merchantShippingAddress || 'Merchant Address Not Provided'}</div>
                            <div className="mb-3">
                                <label htmlFor="trackingNumber" className="form-label">Tracking Number (if applicable)</label>
                                <input type="text" id="trackingNumber" className="form-control" value={customerShipmentTrackingNumber} onChange={(e) => setCustomerShipmentTrackingNumber(e.target.value)} />
                            </div>
                            <div className="mb-3">
                                <label htmlFor="shipmentProof" className="form-label">Photo of Waybill/Receipt</label>
                                <input type="file" id="shipmentProof" className="form-control" accept="image/*" onChange={(e) => { const f = e.target.files[0]; if(f) { setCustomerShipmentProofFile(f); setCustomerShipmentProofPreview(URL.createObjectURL(f)); } }} />
                                {customerShipmentProofPreview && <img src={customerShipmentProofPreview} alt="Preview" className="img-fluid rounded mt-2" style={{maxHeight: '200px'}}/>}
                            </div>
                        </>
                    )}
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>{actionSubmitting ? 'Submitting...' : 'Submit'}</button>
                </form>
            );
            break;
        
        case 'merchant_receipt':
            modalTitle = 'Verify Device Receipt';
            modalBody = (
                <form onSubmit={handleMerchantReceiptSubmit}>
                    <p>Please upload a photo of the device you received as proof of receipt.</p>
                    <div className="mb-3">
                        <input type="file" className="form-control" accept="image/*" onChange={(e) => { const f = e.target.files[0]; if(f) { setMerchantReceiptProofFile(f); setMerchantReceiptProofPreview(URL.createObjectURL(f)); } }} required />
                        {merchantReceiptProofPreview && <img src={merchantReceiptProofPreview} alt="Preview" className="img-fluid rounded mt-2" style={{maxHeight: '200px'}}/>}
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>{actionSubmitting ? 'Confirming...' : 'Confirm Receipt'}</button>
                </form>
            );
            break;

        case 'merchant_payment':
            modalTitle = 'Upload Payment Proof';
            modalBody = (
                <form onSubmit={handleMerchantPaymentSubmit}>
                    <p>Upload a screenshot of the completed transaction as payment proof.</p>
                    <div className="mb-3">
                        <input type="file" className="form-control" accept="image/*" onChange={(e) => { const f = e.target.files[0]; if(f) { setMerchantPaymentProofFile(f); setMerchantPaymentProofPreview(URL.createObjectURL(f)); } }} required />
                        {merchantPaymentProofPreview && <img src={merchantPaymentProofPreview} alt="Preview" className="img-fluid rounded mt-2" style={{maxHeight: '200px'}}/>}
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>{actionSubmitting ? 'Uploading...' : 'Upload Proof'}</button>
                </form>
            );
            break;

        case 'b2c_payment_upload':
            modalTitle = 'Upload Payment Proof';
            modalBody = (
                <form onSubmit={handleB2CPaymentUpload}>
                    <p>Please upload a screenshot or photo of your payment receipt.</p>
                    <div className="mb-3">
                      <input type="file" className="form-control" accept="image/*" onChange={(e) => { const f = e.target.files[0]; if (f) { setPaymentProofFile(f); setPaymentProofPreview(URL.createObjectURL(f)); } }} required />
                    </div>
                    {paymentProofPreview && <img src={paymentProofPreview} alt="Preview" className="img-fluid rounded mb-2" style={{maxHeight: '200px'}}/>}
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>{actionSubmitting ? 'Uploading...' : 'Upload'}</button>
                </form>
            );
            break;
        
        case 'confirm_shipment':
            modalTitle = 'Confirm Shipment';
            modalBody = (
                <form onSubmit={(e) => { e.preventDefault(); handleStatusUpdate('shipped', { successMessage: 'Shipment confirmed!', extraData: { trackingNumber: shipmentTrackingNumber }, logMessage: `Item shipped with tracking: ${shipmentTrackingNumber || 'N/A'}.`, notificationMessage: `Your item has been shipped! Tracking: ${shipmentTrackingNumber || 'N/A'}` }) }}>
                    <div className="mb-3">
                      <label htmlFor="trackingNumber" className="form-label">Tracking Number (Optional)</label>
                      <input type="text" id="trackingNumber" className="form-control" value={shipmentTrackingNumber} onChange={(e) => setShipmentTrackingNumber(e.target.value)} />
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>{actionSubmitting ? 'Confirming...' : 'Confirm Shipment'}</button>
                </form>
            );
            break;

        case 'customer_receipt':
            modalTitle = 'Confirm Item Receipt';
            modalBody = (
                <form onSubmit={handleCustomerReceiptSubmit}>
                    <p>Please upload a photo of the item you received to confirm its arrival.</p>
                    <div className="mb-3">
                        <input type="file" className="form-control" accept="image/*" onChange={(e) => { const f = e.target.files[0]; if(f) { setCustomerReceiptProofFile(f); setCustomerReceiptProofPreview(URL.createObjectURL(f)); } }} required />
                        {customerReceiptProofPreview && <img src={customerReceiptProofPreview} alt="Preview" className="img-fluid rounded mt-2" style={{maxHeight: '200px'}}/>}
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>{actionSubmitting ? 'Confirming...' : 'Confirm Receipt'}</button>
                </form>
            );
            break;
        
        case 'report_issue':
            modalTitle = 'Report an Issue';
            modalBody = (
                <form onSubmit={handleReportIssueSubmit}>
                    <p>Please describe the problem you're experiencing with this completed transaction. This will open a dispute case with the merchant.</p>
                    <div className="mb-3">
                        <label htmlFor="disputeReason" className="form-label">Reason for Dispute</label>
                        <textarea id="disputeReason" className="form-control" rows="4" value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} required></textarea>
                    </div>
                    <button type="submit" className="btn btn-danger" disabled={actionSubmitting}>{actionSubmitting ? 'Submitting...' : 'Open Dispute'}</button>
                </form>
            );
            break;

        case 'leave_review':
            modalTitle = `Review for ${requestDetails.merchantName}`;
            modalBody = (
                <form onSubmit={handleReviewSubmit}>
                    <StarRatingInput
                        label="Responsiveness"
                        rating={ratings.responsiveness}
                        onRatingChange={(rate) => setRatings(prev => ({...prev, responsiveness: rate}))}
                    />
                    <StarRatingInput
                        label="Fairness of Pricing"
                        rating={ratings.fairness}
                        onRatingChange={(rate) => setRatings(prev => ({...prev, fairness: rate}))}
                    />
                    <StarRatingInput
                        label="Quality of Service/Item"
                        rating={ratings.quality}
                        onRatingChange={(rate) => setRatings(prev => ({...prev, quality: rate}))}
                    />
                    <StarRatingInput
                        label="Professionalism"
                        rating={ratings.professionalism}
                        onRatingChange={(rate) => setRatings(prev => ({...prev, professionalism: rate}))}
                    />
                    <div className="mb-3">
                        <label htmlFor="reviewText" className="form-label fw-bold">Written Review (Optional)</label>
                        <textarea
                            id="reviewText"
                            className="form-control"
                            rows="3"
                            value={reviewText}
                            onChange={(e) => setReviewText(e.target.value)}
                        ></textarea>
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>{actionSubmitting ? 'Submitting...' : 'Submit Review'}</button>
                </form>
            );
            break;

        default:
            return null;
    }

    return (
      <>
        <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">{modalTitle}</h5>
                <button type="button" className="btn-close" onClick={closeModal}></button>
              </div>
              <div className="modal-body">
                {actionError && <div className="alert alert-danger">{actionError}</div>}
                {modalBody}
              </div>
            </div>
          </div>
        </div>
        <div className="modal-backdrop fade show"></div>
      </>
    );
  };

  const renderEditModal = () => {
    if (!isEditModalOpen || !editFormData) return null;

    return (
        <>
        <div className="modal fade show" style={{ display: 'block' }} tabIndex="-1">
            <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
            <div className="modal-content">
                <form onSubmit={handleEditSubmit}>
                <div className="modal-header">
                    <h5 className="modal-title">Edit Transaction Details</h5>
                    <button type="button" className="btn-close" onClick={closeEditModal} disabled={actionSubmitting}></button>
                </div>
                <div className="modal-body">
                    {actionError && <div className="alert alert-danger">{actionError}</div>}
                    <div className="row g-3">
                        <div className="col-12"><h6>Device Information</h6></div>
                        <div className="col-md-6">
                            <label className="form-label">Device Brand</label>
                            <input type="text" name="deviceBrand" value={editFormData.deviceBrand || ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>
                        <div className="col-md-6">
                            <label className="form-label">Device Model</label>
                            <input type="text" name="deviceModel" value={editFormData.deviceModel || ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>
                        <div className="col-12">
                            <label className="form-label">Condition/Problem Description</label>
                            <textarea name="conditionDescription" value={editFormData.conditionDescription || ''} onChange={handleEditFormChange} className="form-control" rows="3"></textarea>
                        </div>

                        <div className="col-12"><hr/><h6>Financials</h6></div>
                        <div className="col-md-4">
                            <label className="form-label">Offer Amount (PHP)</label>
                            <input type="number" name="merchantOfferAmount" value={editFormData.merchantOfferAmount ?? ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>
                        <div className="col-md-4">
                            <label className="form-label">Quote Amount (PHP)</label>
                            <input type="number" name="quoteAmount" value={editFormData.quoteAmount ?? ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>
                        <div className="col-md-4">
                            <label className="form-label">Total Amount (PHP)</label>
                            <input type="number" name="totalAmount" value={editFormData.totalAmount ?? ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>
                        
                        <div className="col-12"><hr/><h6>Logistics & Delivery</h6></div>
                        <div className="col-md-6">
                            <label className="form-label">Delivery Address</label>
                            <input type="text" name="deliveryAddress" value={editFormData.deliveryAddress || ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>
                        <div className="col-md-6">
                            <label className="form-label">Logistics Method</label>
                            <input type="text" name="logisticsMethod" value={editFormData.logisticsMethod || ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>
                        <div className="col-md-6">
                            <label className="form-label">Meet-up Location</label>
                            <input type="text" name="meetupLocation" value={editFormData.meetupLocation || ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>
                        <div className="col-md-6">
                            <label className="form-label">Meet-up Date & Time</label>
                            <input type="datetime-local" name="meetupDateTime" value={editFormData.meetupDateTime || ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>
                        <div className="col-md-6">
                            <label className="form-label">Merchant Tracking Number</label>
                            <input type="text" name="trackingNumber" value={editFormData.trackingNumber || ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>
                        <div className="col-md-6">
                            <label className="form-label">Customer Tracking Number</label>
                            <input type="text" name="customerShipmentTrackingNumber" value={editFormData.customerShipmentTrackingNumber || ''} onChange={handleEditFormChange} className="form-control"/>
                        </div>

                        <div className="col-12"><hr/><h6>Reason for Edit</h6></div>
                        <div className="col-12">
                            <label htmlFor="editReason" className="form-label fw-bold">Reason for Changes</label>
                            <select id="editReason" className="form-select" value={editReason} onChange={(e) => setEditReason(e.target.value)} required>
                                <option value="" disabled>Select a reason...</option>
                                {changeReasons.map(reason => <option key={reason} value={reason}>{reason}</option>)}
                            </select>
                            <small className="form-text text-muted">This action is logged and visible in the transaction history.</small>
                        </div>
                    </div>
                </div>
                <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={closeEditModal} disabled={actionSubmitting}>Cancel</button>
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting || !editReason}>
                    {actionSubmitting ? 'Saving...' : 'Save Changes'}
                    </button>
                </div>
                </form>
            </div>
            </div>
        </div>
        <div className="modal-backdrop fade show"></div>
        </>
    );
    };

  if (loading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '50vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!requestDetails) return <div className="alert alert-warning">Request details not available.</div>;

  const isCustomerView = currentUser.uid === requestDetails.customerId;
  const isMerchantView = currentUser.uid === requestDetails.merchantId;
  const isAdminView = currentUser.role === 'admin';

  return (
    <>
      <div className="card">
        <div className="card-header d-flex justify-content-between align-items-center">
          <h4 className="mb-0">Service Request Details</h4>
          {renderStatusBadge(requestDetails.status)}
        </div>
        <div className="card-body">
            {actionError && <div className="alert alert-danger mt-2">{actionError}</div>}
            {actionSuccess && <div className="alert alert-success mt-2">{actionSuccess}</div>}
            
            <TransactionTimeline status={requestDetails.status} requestType={requestDetails.requestType} />

            <ul className="nav nav-pills mb-3" id="pills-tab" role="tablist">
                <li className="nav-item" role="presentation">
                    <button className="nav-link active" id="pills-details-tab" data-bs-toggle="pill" data-bs-target="#pills-details" type="button" role="tab" aria-controls="pills-details" aria-selected="true">Details</button>
                </li>
                <li className="nav-item" role="presentation">
                    <button className="nav-link" id="pills-proofs-tab" data-bs-toggle="pill" data-bs-target="#pills-proofs" type="button" role="tab" aria-controls="pills-proofs" aria-selected="false">Logistics & Proofs</button>
                </li>
                <li className="nav-item" role="presentation">
                    <button className="nav-link" id="pills-history-tab" data-bs-toggle="pill" data-bs-target="#pills-history" type="button" role="tab" aria-controls="pills-history" aria-selected="false">History</button>
                </li>
            </ul>

            <div className="tab-content" id="pills-tabContent">
                <div className="tab-pane fade show active p-2" id="pills-details" role="tabpanel" aria-labelledby="pills-details-tab" tabIndex="0">
                    <div className="row">
                        <div className="col-md-8">
                            <h5>Transaction Info</h5>
                            <p><strong>Request ID:</strong> {requestDetails.id}</p>
                            <p><strong>Request Type:</strong> <span className="text-capitalize">{requestDetails.requestType.replace(/_/g, ' ')}</span></p>
                            <p><strong>Device:</strong> {requestDetails.deviceBrand} {requestDetails.deviceModel}</p>
                            <p><strong>Customer:</strong>
                              {(isMerchantView || isAdminView) ?
                                <Link to={`/app/view-customer-profile/${requestDetails.customerId}`}>{requestDetails.customerName}</Link>
                                : requestDetails.customerName
                              }
                              <small className="text-muted">({requestDetails.customerEmail})</small>
                            </p>
                            <p><strong>Merchant:</strong> {requestDetails.merchantName}</p>
                            <p><strong>Date Submitted:</strong> {requestDetails.createdAt?.toDate().toLocaleString()}</p>
                            <hr/>
                            {requestDetails.conditionDescription && <p><strong>Condition/Problem:</strong> {requestDetails.conditionDescription}</p>}
                            {requestDetails.merchantOfferAmount != null && <p><strong>Offer Amount:</strong> <strong className="text-success">PHP {requestDetails.merchantOfferAmount.toLocaleString()}</strong></p>}
                            {requestDetails.quoteAmount != null && <p><strong>Quote Amount:</strong> <strong className="text-success">PHP {requestDetails.quoteAmount.toLocaleString()}</strong></p>}
                            {requestDetails.totalAmount != null && <p><strong>Total Amount:</strong> <strong className="text-success">PHP {requestDetails.totalAmount.toLocaleString()}</strong></p>}
                            {requestDetails.deliveryAddress && <p><strong>Delivery Address:</strong> {requestDetails.deliveryAddress}</p>}
                            {requestDetails.trackingNumber && <p><strong>Merchant Tracking Number:</strong> {requestDetails.trackingNumber}</p>}
                        </div>
                        <div className="col-md-4">
                            <h6>Initial Device Images</h6>
                            {requestDetails.imageUrls && requestDetails.imageUrls.length > 0 ? (
                                <a href={requestDetails.imageUrls[0]} target="_blank" rel="noopener noreferrer">
                                    <img src={requestDetails.imageUrls[0]} alt="Device" className="img-fluid rounded border" />
                                </a>
                            ) : <p className="text-muted">No images provided.</p>}
                        </div>
                    </div>
                </div>

                <div className="tab-pane fade p-2" id="pills-proofs" role="tabpanel" aria-labelledby="pills-proofs-tab" tabIndex="0">
                    <h5>Logistics & Proofs</h5>
                    <div className="row g-4">
                         <div className="col-md-6">
                            {requestDetails.logisticsMethod && <p><strong>Logistics Method:</strong> {requestDetails.logisticsMethod}</p>}
                            {requestDetails.meetupLocation && <p><strong>Meet-up Location:</strong> {requestDetails.meetupLocation}</p>}
                            {requestDetails.meetupDateTime && <p><strong>Meet-up Time:</strong> {new Date(requestDetails.meetupDateTime).toLocaleString()}</p>}
                            {requestDetails.customerShipmentTrackingNumber && <p><strong>Customer Tracking Number:</strong> {requestDetails.customerShipmentTrackingNumber}</p>}
                        </div>
                        <div className="col-12"><hr className="my-0"/></div>
                        {requestDetails.customerShipmentProofImageUrl && (<div className="col-md-4 text-center"><h6>Customer's Shipment Proof (C2B)</h6><a href={requestDetails.customerShipmentProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={requestDetails.customerShipmentProofImageUrl} alt="Shipment Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                        {requestDetails.paymentProofImageUrl && (<div className="col-md-4 text-center"><h6>Customer's Payment Proof (B2C)</h6><a href={requestDetails.paymentProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={requestDetails.paymentProofImageUrl} alt="Payment Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                        {requestDetails.merchantReceiptProofImageUrl && (<div className="col-md-4 text-center"><h6>Merchant's Proof of Receipt (C2B)</h6><a href={requestDetails.merchantReceiptProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={requestDetails.merchantReceiptProofImageUrl} alt="Receipt Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                        {requestDetails.merchantPaymentProofImageUrl && (<div className="col-md-4 text-center"><h6>Merchant's Payment Proof (C2B)</h6><a href={requestDetails.merchantPaymentProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={requestDetails.merchantPaymentProofImageUrl} alt="Merchant Payment Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                        {requestDetails.customerReceiptProofImageUrl && (<div className="col-md-4 text-center"><h6>Customer's Proof of Receipt (B2C)</h6><a href={requestDetails.customerReceiptProofImageUrl} target="_blank" rel="noopener noreferrer"><img src={requestDetails.customerReceiptProofImageUrl} alt="Customer Receipt Proof" className="img-fluid rounded border" style={{maxHeight: '200px'}} /></a></div>)}
                    </div>
                </div>

                <div className="tab-pane fade p-2" id="pills-history" role="tabpanel" aria-labelledby="pills-history-tab" tabIndex="0">
                     <h5>Transaction History</h5>
                     {activityLogs.length > 0 ? (
                        <ul className="list-group list-group-flush">
                            {activityLogs.map((log) => (
                                <li key={log.id} className="list-group-item d-flex justify-content-between align-items-start">
                                    <div>
                                        <p className="mb-1">{log.message}</p>
                                        <small className="text-muted">By: {log.user.name}</small>
                                    </div>
                                    <small className="text-muted">{log.timestamp?.toDate().toLocaleString()}</small>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-muted">No history for this transaction yet.</p>
                    )}
                </div>
            </div>
          
            <div className="mt-4 pt-3 border-top">
                <h5>Actions</h5>
                <div className="d-flex flex-wrap gap-2">
                    {isCustomerView && renderCustomerActions()}
                    {isMerchantView && renderMerchantActions()}
                    {isAdminView && (
                        <>
                            {!requestDetails.status.startsWith('cancelled') && (
                                <button className="btn btn-warning" onClick={openEditModal} disabled={actionSubmitting}>
                                    <i className="bi bi-pencil-square me-2"></i>Edit / Override Transaction
                                </button>
                            )}
                            {requestDetails.hasDispute && disputeId && (
                                <button className="btn btn-danger" onClick={() => navigate(`/app/dispute/${disputeId}`)}>
                                    <i className="bi bi-shield-exclamation me-2"></i>View Dispute as Admin
                                </button>
                            )}
                        </>
                    )}
                </div>
                {renderOverdueActions()}
            </div>
        </div>
      </div>
      
      {renderModal()}
      {renderEditModal()}
    </>
  );
}

export default ServiceRequestDetailsView;