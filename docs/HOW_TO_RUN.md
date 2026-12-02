# How to Run the DRW Prototype

## 1. Install dependencies

```bash
cd drw-prototype
pip install -r requirements.txt
```

(If you prefer a virtual environment: `python -m venv .venv && source .venv/bin/activate`)

## 2. Run the dashboard

```bash
streamlit run app.py
```

Open the URL shown (usually http://localhost:8501).

## 3. Recommended first walkthrough

1. Go to **Hire DRW**
   - Name: `Alex Claims`
   - Role: `Claims Research Analyst`
   - Department: `Claims`
   - Keep default permissions or add more
   - Click **Hire DRW**

2. Go to **Dashboard** — you should see the new DRW with Employee ID (e.g. DRW-1001) and its computer.

3. Go to **Assign Task**
   - Select the DRW
   - Title: `Research recent regulatory changes for property claims`
   - Description: `Summarize the key points and prepare an email summary to the team.`
   - Click **Run Task**

4. Observe the agent steps. Because the description mentions email, the agent will raise an **Access Request** for `email_send`.

5. Go to **Access Requests** → Approve the request.

6. Re-run a similar task — now the DRW has the extra permission.

7. Check **Activity Log** for the full audit trail.

## Using real Grok

Set your API key:

```bash
export XAI_API_KEY=your_key_here
```

Then check the box “Use real Grok API” when assigning a task.

Note: The current agent loop is still simplified. A production version needs proper tool calling, conversation history, and computer-use integration.
