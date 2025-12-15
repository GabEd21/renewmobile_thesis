/**
 * Calculates the number of business days (Mon-Fri) between a start date and now.
 * @param {Date} startDate The start date of the period.
 * @returns {number} The number of business days that have passed.
 */
export const calculateBusinessDays = (startDate) => {
  if (!(startDate instanceof Date) || isNaN(startDate)) {
    return 0;
  }

  let count = 0;
  const curDate = new Date(startDate.getTime());
  const today = new Date();
  today.setHours(0, 0, 0, 0); // Normalize today's date to the beginning of the day

  while (curDate <= today) {
    const dayOfWeek = curDate.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) { // 0 = Sunday, 6 = Saturday
      count++;
    }
    curDate.setDate(curDate.getDate() + 1);
  }
  // Subtract the initial day if we're counting days *after* the start date
  return count > 0 ? count -1 : 0;
};

/**
 * Determines the timeliness status of a service request.
 * @param {object} serviceRequest The service request object from Firestore.
 * @returns {{isOverdue: boolean, isWarning: boolean, message: string | null, code: string | null}}
 */
export const getTransactionTimeliness = (serviceRequest) => {
  const defaultState = { isOverdue: false, isWarning: false, message: null, code: null };

  if (!serviceRequest?.status || !serviceRequest.updatedAt?.toDate) {
    return defaultState;
  }

  const lastUpdated = serviceRequest.updatedAt.toDate();
  const now = new Date();
  const ageInHours = (now.getTime() - lastUpdated.getTime()) / (1000 * 60 * 60);

  switch (serviceRequest.status) {
    case 'pending_customer_review':
      if (ageInHours > 72) {
        return { isOverdue: true, isWarning: false, message: 'Overdue', code: 'OFFER_EXPIRED' };
      }
      if (ageInHours > 48) {
        return { isOverdue: false, isWarning: true, message: 'Expires Soon', code: 'OFFER_WARNING' };
      }
      break;

    case 'customer_accepted_merchant_offer':
    case 'payment_verified_by_merchant':
      const businessDaysPassed = calculateBusinessDays(lastUpdated);
      if (businessDaysPassed > 3) {
        return { isOverdue: true, isWarning: false, message: 'Overdue', code: 'SHIPPING_OVERDUE' };
      }
      break;

    case 'shipped':
    case 'device_shipped_by_customer':
      const calendarDaysPassed = Math.floor(ageInHours / 24);
      if (calendarDaysPassed > 9) {
        return { isOverdue: false, isWarning: true, message: 'Awaiting Buyer Confirmation', code: 'RECEIPT_OVERDUE' };
      }
      break;
      
    default:
      return defaultState;
  }

  return defaultState;
};