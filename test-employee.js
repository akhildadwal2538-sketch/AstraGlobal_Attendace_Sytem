const axios = require('axios');

async function test() {
    try {
        console.log('\n=== Testing Employee Creation ===\n');

        console.log('Step 1: Getting auth token...');
        const loginRes = await axios.post('http://localhost:4000/api/auth/login', {
            email: 'director@company.com',
            password: 'password123'
        });

        const token = loginRes.data.token;
        console.log(`✓ Got token\n`);

        const uniqueId = `EMP${Date.now()}`;
        const uniqueEmail = `test${Date.now()}@company.com`;

        const data = {
            employeeId: uniqueId,
            name: 'Test Employee',
            email: uniqueEmail,
            password: 'password123',
            role: 'AGENT',
            supervisorId: ''
        };

        console.log(`Step 2: Creating employee...`);
        console.log(`  employeeId: ${uniqueId}`);
        console.log(`  email: ${uniqueEmail}\n`);

        const res = await axios.post('http://localhost:4000/api/admin/employees', data, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        console.log(`✓ Success!`);
        console.log(JSON.stringify(res.data, null, 2));
    } catch (err) {
        if (err.response) {
            console.error(`✗ Error (${err.response.status}):`, err.response.data);
        } else {
            console.error(`✗ Error:`, err.message);
        }
    }
}

test();
