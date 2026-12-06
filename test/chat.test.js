'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildChatContactsFilter, getChatContactRole } = require('../realtime/chat');

test('chat contacts expose customers to admins and admins to customers', () => {
    assert.deepEqual(buildChatContactsFilter('admin-id', 'admin'), {
        _id: { $ne: 'admin-id' },
        role: 'customer'
    });

    assert.deepEqual(buildChatContactsFilter('customer-id', 'customer'), {
        _id: { $ne: 'customer-id' },
        role: 'admin'
    });

    assert.equal(getChatContactRole('admin'), 'customer');
    assert.equal(getChatContactRole('customer'), 'admin');
});
