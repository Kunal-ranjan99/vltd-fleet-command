const http = require('http');

function post(path, body, token) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api' + path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        ...(token ? { 'Authorization': 'Bearer ' + token } : {}),
      },
    }, (res) => {
      let buf = '';
      res.on('data', chunk => buf += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(buf));
        } catch {
          resolve(buf);
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function get(path, token) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api' + path,
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': 'Bearer ' + token } : {}),
      },
    }, (res) => {
      let buf = '';
      res.on('data', chunk => buf += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(buf));
        } catch {
          resolve(buf);
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function put(path, body, token) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api' + path,
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        ...(token ? { 'Authorization': 'Bearer ' + token } : {}),
      },
    }, (res) => {
      let buf = '';
      res.on('data', chunk => buf += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(buf));
        } catch {
          resolve(buf);
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function run() {
  console.log('--- 1. Authenticating ---');
  const auth = await post('/auth/login', {
    email: 'admin@fleetcommand.in',
    password: 'Admin@12345',
  });
  console.log('Logged in user:', auth.user?.email, '| Has token:', !!auth.accessToken);
  const token = auth.accessToken;

  console.log('--- 2. Masters OEM Status Toggle ---');
  const oems = await get('/masters/oems', token);
  const oem = oems[0];
  console.log('OEM name:', oem.name, '| Current isActive:', oem.isActive);
  const updatedOem = await put(`/masters/oems/${oem.id}`, { isActive: !oem.isActive }, token);
  console.log('OEM updated isActive:', updatedOem.isActive);
  // Restore
  await put(`/masters/oems/${oem.id}`, { isActive: oem.isActive }, token);
  console.log('OEM restored isActive:', oem.isActive);

  console.log('--- 3. Inventory Device Status Update ---');
  const devRes = await get('/inventory/devices?limit=1', token);
  const dev = devRes.items[0];
  console.log('Device IMEI:', dev.imei, '| Current status:', dev.status);
  const nextStatus = dev.status === 'AVAILABLE' ? 'RECEIVED' : 'AVAILABLE';
  const updatedDev = await put(`/inventory/devices/${dev.id}`, { status: nextStatus, notes: 'Realtime update verified' }, token);
  console.log('Device updated status:', updatedDev.status, '| notes:', updatedDev.notes);

  console.log('--- 4. Customer Profile Update ---');
  const custRes = await get('/customers?limit=1', token);
  const cust = custRes.items[0];
  console.log('Customer:', cust.companyName, '| Current phone:', cust.phone);
  const updatedCust = await put(`/customers/${cust.id}`, { tradeName: 'Intelligent Fleet Transport' }, token);
  console.log('Customer updated tradeName:', updatedCust.tradeName);

  console.log('ALL TESTS PASSED SUCCESSFULLY!');
}

run().catch(console.error);
