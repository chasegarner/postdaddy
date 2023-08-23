# SQS Service Audit

This document covers all services that trigger lambdas when SQS messages are received.

## Reddit Post Submission Service

### Queue Properties

- Max Receive Count: 3
- Visibility Timeout: 5m
- FIFO: no

### Lambda Event Properties

- Polling Type: Short
- Batch Size: 3 items
- Lambda Timeout: 3m
- Handles Timeouts: No, no signal handling
- Idempotency
    - Posts: Before preparing the post for submission, the operation will exit early if the LifecycleStatus is not "scheduled"
    - Deletion: Not an issue
    - Stats Update: Not an issue

## Payment Listener Service

### Queue Properties

- Max Receive Count: 3
- Visibility Timeout: 1m
- FIFO: yes

### Lambda Event Properties

- Polling Type: Short
- Batch Size: 2 items
- Lambda Timeout: 20s
- Handles Timeouts: No, no signal handling
- Idempotency: Uses FIFO queue, but otherwise no ops have built-in idempotency handling

## Event Runner Service

### Queue Properties

- Max Receive Count: 3
- Visibility Timeout: 1m
- FIFO: no

### Lambda Event Properties

- Polling Type: Short
- Batch Size: 3 items
- Lambda Timeout: 30s
- Handles Timeouts: No
- Idempotency: Each event type would have to be idempotent; this is its own task

## Uploadcare Hook Service

### Queue Properties

- Max Receive Count: 3
- Visibility Timeout: 40s
- FIFO: No

### Lambda Event Properties

- Polling Type: Short
- Batch Size: 5 items
- Lambda Timeout: 20s
- Handles Timeouts: No
- Idempotency: Should be, per I comment I have in code

## Reddit Indexing Service

### Queue Properites

- Max Receive Count: 3
- Visibility Timeout: 180s
- FIFO: yes

### Lambda Event Properties

- Polling Type: Short
- Batch Size: 1
- Lambda Timeout: 90s
- Handles Timeouts: No
- Idempotency: Yes

## Social User Linkage Service

### Queue Properties

- Max Receive Count: 3
- Visibility Timeout: 12s (This is a very time-sensitive operation)
- FIFO: yes

### Lambda Event Properties

- Polling Type: Short
- Batch Size: 1
- Lambda Timeout: 10s
- Handles Timeouts: No
- Idempotency: Very sure that it is, especially with FIFO de-dup ID
