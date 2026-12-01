-- Switching hotbar slots feels instant: the moment you pick a slot, a local copy of the item appears in your
-- right hand (and the old one disappears), while the server makes the real tool. When the real tool arrives
-- the copy goes; if it never comes (the server said no), the copy goes after a moment and the old tool
-- shows again. Nobody else sees the copy.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Items = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Items"))

local Held = {}
local copy -- the local model in the hand
local hidden = {} -- parts of the old real tool, hidden until the server swaps it

local function restore()
	for p in pairs(hidden) do if p.Parent then p.LocalTransparencyModifier = 0 end end
	table.clear(hidden)
end

local function clear()
	if copy then copy:Destroy() copy = nil end
end

-- the character now holds `id` (nil: empty hand)
function Held.show(char, id)
	clear()
	restore()
	if not char then return end
	local real = char:FindFirstChildOfClass("Tool")
	if real and real:GetAttribute("ItemId") == id then return end
	-- hide the tool that is about to go
	if real then
		for _, p in ipairs(real:GetDescendants()) do
			if p:IsA("BasePart") then p.LocalTransparencyModifier = 1 hidden[p] = true end
		end
	end
	local d = id and Items.get(id)
	-- lights go to the off hand: the server shows those
	if not d or d.kind == "light" then return end
	local hand = char:FindFirstChild("RightHand")
	local grip = hand and hand:FindFirstChild("RightGripAttachment")
	local tool = grip and Items.buildTool(id)
	if not tool then return end
	local handle = tool:FindFirstChild("Handle")
	if not handle then tool:Destroy() return end
	local m = Instance.new("Model")
	m.Name = "HeldCopy"
	for _, ch in ipairs(tool:GetChildren()) do ch.Parent = m end
	for _, p in ipairs(m:GetDescendants()) do
		if p:IsA("BasePart") then
			p.Anchored = false
			p.CanCollide, p.CanQuery, p.CanTouch, p.Massless = false, false, false, true
		end
	end
	-- the same grip a real tool gets
	local w = Instance.new("Weld")
	w.Part0, w.Part1 = hand, handle
	w.C0, w.C1 = grip.CFrame, tool.Grip
	w.Parent = handle
	tool:Destroy()
	m.Parent = char
	copy = m
	task.delay(1.5, function()
		if copy == m then clear() restore() end
	end)
end

-- the real tool reached the character: the copy and the hidden old tool are done with
function Held.watch(char)
	char.ChildAdded:Connect(function(t)
		if t:IsA("Tool") then clear() table.clear(hidden) end
	end)
	char.ChildRemoved:Connect(function(t)
		if t:IsA("Tool") then
			for p in pairs(hidden) do if p:IsDescendantOf(t) then hidden[p] = nil end end
		end
	end)
end

return Held
