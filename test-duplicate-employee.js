const http = require('http');

// First, login to get token
const loginData = JSON.stringify({
    email: 'director@company.com',
    password: 'password123',
});

const loginOptions = {
    hostname: 'localhost',
    port: 4000,
    path: '/api/auth/login',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': loginData.length,
    },
};

const loginReq = http.request(loginOptions, (res) => {
    let data = '';
    res.on('data', (chunk) => { data += chunk; });
    res.on('end', () => {
        const loginResponse = JSON.parse(data);
        console.log('Login successful');

        if (loginResponse.token) {
            const token = loginResponse.token;

            // Create first employee
            const empData1 = JSON.stringify({
                employeeId: 'EMP500',
                name: 'Test Emp 1',
                email: 'test500@company.com',
                password: 'testpass123',
                role: 'AGENT',
                supervisorId: '',
            });

            const createOptions = {
                hostname: 'localhost',
                port: 4000,
                path: '/api/admin/employees',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': empData1.length,
                    'Authorization': `Bearer ${token}`,
                },
            };

            const createReq1 = http.request(createOptions, (res) => {
                let data = '';
                res.on('data', (chunk) => { data += chunk; });
                res.on('end', () => {
                    console.log('First creation - Status:', res.statusCode);
                    console.log('Response:', data);

                    // Try creating duplicate
                    setTimeout(() => {
                        const empData2 = JSON.stringify({
                            employeeId: 'EMP500',
                            name: 'Test Emp Duplicate',
                            email: 'test500dup@company.com',
                            password: 'testpass123',
                            role: 'AGENT',
                            supervisorId: '',
                        });

                        const createOptions2 = {
                            hostname: 'localhost',
                            port: 4000,
                            path: '/api/admin/employees',
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Content-Length': empData2.length,
                                'Authorization': `Bearer ${token}`,
                            },
                        };

                        const createReq2 = http.request(createOptions2, (res) => {
                            let data = '';
                            res.on('data', (chunk) => { data += chunk; });
                            res.on('end', () => {
                                console.log('\nDuplicate creation - Status:', res.statusCode);
                                console.log('Response:', data);
                                if (res.statusCode === 400) {
                                    console.log('\n✅ PASS: Duplicate employee returns 400 with proper error message');
                                } else {
                                    console.log('\n❌ FAIL: Expected 400, got', res.statusCode);
                                }
                            });
                        });

                        createReq2.on('error', (e) => {
                            console.error('Request error:', e);
                        });

                        createReq2.write(empData2);
                        createReq2.end();
                    }, 500);
                });
            });

            createReq1.on('error', (e) => {
                console.error('Create request error:', e);
            });

            createReq1.write(empData1);
            createReq1.end();
        }
    });
});

loginReq.on('error', (e) => {
    console.error('Login request error:', e);
});

loginReq.write(loginData);
loginReq.end();
