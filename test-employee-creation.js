const axios = require('axios');

async function testEmployeeCreation() {
    try {
        // First, let's login to get a valid token
        console.log('\n=== Testing Employee Creation ===\n');

        // Get a valid token by logging in with a director account
        console.log('Step 1: Getting auth token with director@company.com...');
        const loginRes = await axios.post('http://localhost:4000/api/auth/login', {
            email: 'director@company.com',
            password: 'password123'
        });

        const token = loginRes.data.token;
        console.log(`✓ Got token: ${token.substring(0, 20)}...`);

        // Try to create a new employee with a unique ID
        const uniqueId = `EMP${Date.now()}`;
        const uniqueEmail = `test${Date.now()}@company.com`;

        const employeeData = {
            employeeId: uniqueId,
            name: 'Test Employee',
            email: uniqueEmail,
            password: 'password123',
            role: 'AGENT',
            supervisorId: ''  // Empty string like frontend sends
        };

        console.log(`\nStep 2: Creating employee with data:`);
        console.log(`  - employeeId: ${uniqueId}`);
        console.log(`  - email: ${uniqueEmail}`);
        console.log(`  - role: AGENT`);
        console.log(`  - supervisorId: "" (empty string)`);

        const createRes = await axios.post(
            'http://localhost:4000/api/admin/employees',
            employeeData,
            {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            }
        );

        console.log(`\n✓ Employee created successfully!`);
        console.log(`Response:`, createRes.data);
    } catch (err) {
        if (err.response) {
            console.error(`\n✗ Error (Status ${err.response.status}):`, err.response.data);
        } else {
            console.error(`\n✗ Error:`, err.message);
        }

        testEmployeeCreation();
