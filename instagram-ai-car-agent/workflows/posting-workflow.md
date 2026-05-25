# Workflow: Posting

## Start Condition
- Manager Agent has given "GO" approval.
- Schedule time is reached.

## Step-by-Step Process
- Manager Agent executes the Meta Publishing skill.
- Video and Caption are uploaded via official API.
- Manager Agent verifies the post layout and caption formatting.
- Analytics Agent records the "Time of Post" and "Initial Reach".

## Decision Points
- Did the API upload succeed?
- Is the video playing correctly on the live app?

## Retry Process
- If API fails, wait 5 minutes and retry once. If it fails again, escalate to the user.

## Final Output
- Live Instagram Reel.
