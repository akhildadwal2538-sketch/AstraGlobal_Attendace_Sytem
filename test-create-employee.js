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
        console.log('Login Response:', loginResponse);

        if (loginResponse.token) {
            const token = loginResponse.token;
            console.log('Token:', token.substring(0, 50) + '...');

            // Now try to create an employee
            const employeeData = JSON.stringify({
                employeeId: 'EMP999',
                name: 'Test Employee',
                email: 'test@company.com',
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
                    'Content-Length': employeeData.length,
                    'Authorization': `Bearer ${token}`,
                },
            };

            const createReq = http.request(createOptions, (res) => {
                let data = '';
                res.on('data', (chunk) => { data += chunk; });
                res.on('end', () => {
                    console.log('Status Code:', res.statusCode);
                    console.log('Response:', data);
                });
            });

            createReq.on('error', (e) => {
                console.error('Create request error:', e);
            });

            createReq.write(employeeData);
            createReq.end();
        }
    });
});

loginReq.on('error', (e) => {
    console.error('Login request error:', e);
});

loginReq.write(loginData);
loginReq.end();
