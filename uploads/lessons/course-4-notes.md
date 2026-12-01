# Computer Networking Basics — course notes

Understand how data travels: the OSI model, IP addressing, subnetting and the protocols you use every day.

## Foundations

### What is a network?
A network is two or more devices sharing resources over a medium by agreed rules.
- LAN, WAN and the internet
- Topologies: star, bus, ring

### The OSI and TCP/IP models
Layering splits the job: each layer talks to the same layer on the other side.
- Seven OSI layers, four TCP/IP layers
- Encapsulation adds a header at each layer

### Network devices
Switches forward frames inside a LAN, routers forward packets between networks.
- Hubs are obsolete
- Access points bridge Wi-Fi to Ethernet

## Addressing

### IPv4 addresses and masks
An IPv4 address has a network part and a host part, separated by the subnet mask.
- Private ranges: 10/8, 172.16/12, 192.168/16
- /24 means 24 network bits

### Subnetting step by step
Borrow host bits to create more, smaller networks; each borrowed bit doubles the subnets.
- Block size = 256 − mask octet
- Usable hosts = 2^h − 2

### DHCP and DNS
DHCP hands out addresses automatically; DNS turns names into addresses.
- DNS is a distributed phone book
- Lease times can be tuned

## Everyday protocols

### HTTP, HTTPS and TLS
HTTPS is HTTP carried inside a TLS-encrypted connection.
- Certificates prove identity
- Port 443 vs port 80

### Troubleshooting with ping and traceroute
ping tests reachability and latency; traceroute shows each hop on the path.
- Start at layer 1
- Isolate: local, gateway, remote

### Lab: design a small office network
Plan addressing for 3 departments, choose devices and document the design.
- Leave room for growth
- Document every VLAN


— StudyHall, Computer Networking Basics
