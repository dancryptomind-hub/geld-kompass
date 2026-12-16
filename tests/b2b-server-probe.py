"""One explicitly requested integration probe, manual CI runs only. No retries."""
import json
import urllib.error
import urllib.request

request = urllib.request.Request(
    "https://cwznthfefbeglamnwyry.supabase.co/functions/v1/website-check",
    data=json.dumps({"url": "https://geld-kompass.com/einbinden/", "requested": True}).encode(),
    headers={"Origin": "https://geld-kompass.com", "Content-Type": "application/json",
             # This is the existing public website key, not an account or server secret.
             "apikey": "sb_publishable_OAzhy63__bAdBHq7H7NqUA_RqxB_qhc"},
)
with urllib.request.urlopen(request, timeout=20) as response:
    assert response.status == 200, "Real backend must succeed"
    result = json.load(response)
assert result["url"] == "https://geld-kompass.com/einbinden/"
assert result["report"]["inputStatus"] == "html"
assert result["report"]["viewport"] is True
assert result["report"]["calculatorEvidence"] is True
assert "Geld-Kompass" in result["report"]["title"]
print(json.dumps({"status": 200, "response": result}, ensure_ascii=False))
