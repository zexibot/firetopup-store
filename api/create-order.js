// Vercel Serverless Function: Create Order via ZexiPay
// Security: Keeps X-API-Key and X-API-Secret strictly on the server

const productsTable = require('./products-table.js');

module.exports = async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'error', message: 'Method Not Allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { productId, uid, nickname, customerMobile, callbackUrl } = body;

    if (!productId || !uid) {
      return res.status(400).json({ status: 'error', message: 'Missing productId or UID' });
    }

    // Dynamic & Authoritative Price Resolution
    let product = productsTable[productId];
    let numAmount;

    if (body.amount && Number(body.amount) > 0) {
      const clientAmount = Number(body.amount);
      if (product) {
        const basePrice = Number(product.price);
        // Allow dynamic discount within safe 0% to 15% range
        if (clientAmount >= Math.floor(basePrice * 0.85) && clientAmount <= basePrice) {
          numAmount = clientAmount.toFixed(2);
        } else {
          numAmount = basePrice.toFixed(2);
        }
      } else {
        product = {
          id: productId,
          name: body.productName || 'TopUp Package',
          price: clientAmount.toFixed(2)
        };
        numAmount = clientAmount.toFixed(2);
      }
    } else if (product) {
      numAmount = Number(product.price).toFixed(2);
    }

    if (!product || !numAmount) {
      return res.status(400).json({ status: 'error', message: 'Invalid product selected' });
    }

    const orderId = `FF_${Date.now()}_${Math.floor(Math.random() * 9000 + 1000)}`;
    const apiKey = process.env.ZEXIPAY_API_KEY;
    const apiSecret = process.env.ZEXIPAY_API_SECRET;

    // Check if live ZexiPay credentials are provided
    if (!apiKey || !apiSecret || apiKey.includes('your_server_side')) {
      return res.status(500).json({
        status: 'error',
        message: 'ZexiPay API Key / Secret is missing or not configured on Vercel.'
      });
    }

    // Clean customer name for gateway
    const cleanNick = (nickname || `UID_${uid}`).replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 50) || 'Gamer';

    // Live ZexiPay Integration - Create Order
    const createOrderPayload = {
      order_id: orderId,
      amount: numAmount,
      customer_name: cleanNick,
      customer_mobile: customerMobile || '+919876543210',
      callback_url: callbackUrl || (req.headers.origin ? `${req.headers.origin}/store.html` : 'https://free-fire-topup.shop'),
      is_reusable: false
    };

    const zexiResp = await fetch('https://zexipay.com/api/create-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
        'X-API-Secret': apiSecret
      },
      body: JSON.stringify(createOrderPayload)
    });

    const zexiData = await zexiResp.json();

    if (!zexiResp.ok || zexiData.status !== 'success') {
      return res.status(zexiResp.status || 400).json({
        status: 'error',
        message: zexiData.message || 'Failed to create ZexiPay order'
      });
    }

    // Prepare in-app embedded checkout details (UPI URI, QR code image, provider)
    let checkoutDetails = {};
    try {
      const prepResp = await fetch('https://zexipay.com/api/prepare-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey,
          'X-API-Secret': apiSecret
        },
        body: JSON.stringify({ order_id: orderId })
      });
      const prepData = await prepResp.json();
      if (prepResp.ok && prepData.status === 'success' && prepData.data) {
        checkoutDetails = prepData.data;
      }
    } catch (_) {}

    const orderData = zexiData.data || {};

    // Extract exact final amount from upi_uri (e.g. &am=86.08) if present, or gateway amount, or numAmount
    let finalPayableAmount = numAmount;
    if (checkoutDetails.upi_uri) {
      const match = checkoutDetails.upi_uri.match(/[?&]am=([0-9.]+)/i);
      if (match && match[1]) {
        finalPayableAmount = match[1];
      }
    } else if (orderData.amount) {
      finalPayableAmount = String(orderData.amount);
    }

    return res.status(200).json({
      status: 'success',
      data: {
        order_id: orderId,
        amount: finalPayableAmount,
        currency: 'INR',
        payment_url: orderData.payment_url || checkoutDetails.payment_url,
        upi_uri: checkoutDetails.upi_uri || null,
        qr_image_url: checkoutDetails.qr_image_url || null,
        payee_name: checkoutDetails.payee_name || 'Merchant',
        expires_at_unix: checkoutDetails.expires_at_unix || (Math.floor(Date.now() / 1000) + 3600)
      }
    });

  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message || 'Internal Server Error' });
  }
};
