-- pg_net headers contain private scheduler credentials. Only backend roles may inspect or modify the queue.
grant all privileges on table net.http_request_queue to postgres, service_role;
revoke all privileges on table net.http_request_queue from public, anon, authenticated;
