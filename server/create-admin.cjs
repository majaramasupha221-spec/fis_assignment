require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const mongoose = require('mongoose');
const readline = require('readline/promises');
const { stdin, stdout } = require('process');
const { User, hashPassword } = require('./auth.cjs');

function promptSecret(prompt) {
    if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
        return Promise.reject(new Error('Run this command in an interactive terminal so passwords are not echoed.'));
    }

    return new Promise((resolve, reject) => {
        let value = '';
        const finish = (error, result) => {
            stdin.removeListener('data', onData);
            stdin.setRawMode(false);
            stdin.pause();
            stdout.write('\n');
            if (error) reject(error);
            else resolve(result);
        };
        const onData = input => {
            for (const character of input.toString('utf8')) {
                if (character === '\u0003') return finish(new Error('Administrator setup cancelled.'));
                if (character === '\n' || character === '\r') return finish(null, value);
                if (character === '\u0008' || character === '\u007f') {
                    if (value.length) {
                        value = Array.from(value).slice(0, -1).join('');
                        stdout.write('\b \b');
                    }
                    continue;
                }
                if (character >= ' ') {
                    value += character;
                    stdout.write('*');
                }
            }
        };
        stdout.write(prompt);
        stdin.resume();
        stdin.setRawMode(true);
        stdin.on('data', onData);
    });
}

async function main() {
    if (!process.env.MONGODB_URI) {
        throw new Error('MONGODB_URI is missing. Configure it in .env first.');
    }
    await mongoose.connect(process.env.MONGODB_URI);
    const terminal = readline.createInterface({ input: stdin, output: stdout });
    try {
        const legacyAdmin = await User.findOne({ role: 'systemAdmin' });
        if (legacyAdmin) {
            legacyAdmin.role = 'it';
            await legacyAdmin.save();
            console.log('Upgraded the existing system administrator account to IT admin.');
            return;
        }
        if (await User.exists({ role: 'it' })) {
            throw new Error('An IT administrator already exists. Ask an IT administrator to create accounts.');
        }
        const name = (await terminal.question('Administrator name: ')).trim();
        const email = (await terminal.question('Administrator email: ')).trim().toLowerCase();
        terminal.close();
        const password = await promptSecret('Password: ');
        const confirmation = await promptSecret('Confirm password: ');

        if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw new Error('Enter a name and a valid email address.');
        }
        if (!password) {
            throw new Error('Enter a password.');
        }
        if (password !== confirmation) {
            throw new Error('The passwords do not match.');
        }

        await User.create({
            name,
            email,
            passwordHash: await hashPassword(password),
            role: 'it',
        });
        console.log(`Created the first IT administrator (${email}).`);
    } finally {
        terminal.close();
        if (stdin.isTTY && typeof stdin.setRawMode === 'function') stdin.setRawMode(false);
        await mongoose.disconnect();
    }
}

main().catch(error => {
    console.error(`Could not create IT administrator: ${error.message}`);
    process.exitCode = 1;
});
