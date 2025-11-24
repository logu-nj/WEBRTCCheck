using Microsoft.AspNetCore.SignalR;

public class CallHub : Hub
{
    public async Task SendOffer(string target, string offer)
    {
        await Clients.Client(target).SendAsync("ReceiveOffer", Context.ConnectionId, offer);
    }

    public async Task SendAnswer(string target, string answer)
    {
        await Clients.Client(target).SendAsync("ReceiveAnswer", Context.ConnectionId, answer);
    }

    public async Task SendIceCandidate(string target, string candidate)
    {
        await Clients.Client(target).SendAsync("ReceiveIceCandidate", Context.ConnectionId, candidate);
    }
}
